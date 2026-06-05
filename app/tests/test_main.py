import json
import unittest
from unittest.mock import patch, MagicMock
import sys
import os

# Insert parent dir to import app modules
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from main import app, simulator
import aws_simulator
import forecaster

class TestFinOpsPlatform(unittest.TestCase):
    def setUp(self):
        """Set up Flask test client and reset simulator state."""
        app.config["TESTING"] = True
        self.client = app.test_client()
        # Reset state before each test
        simulator.reset_simulation()
        # Reset global app variables to prevent test leakage
        import main
        main.budget_limit = 500.0
        main.k8s_remediated = False

    def tearDown(self):
        """Reset simulator state after each test."""
        simulator.reset_simulation()

    # ==========================================================================
    # AWS Simulator Unit Tests
    # ==========================================================================
    def test_aws_simulator_costs(self):
        """Test simulator cost calculations."""
        costs = simulator.get_aws_costs()
        # Default wasteful runrate totals:
        # EC2 dev-web-server = 0.0832
        # EC2 prod-api-server = 0.1920
        # EBS backup-vol = 0.0548
        # RDS analytics-replica = 0.5000
        # S3 log-archive = 0.3204
        # Total = 1.1504 / hour = ~27.61 / day
        self.assertAlmostEqual(costs["hourly_total"], 1.1504, places=3)
        self.assertAlmostEqual(costs["daily_total"], 27.61, places=1)
        self.assertAlmostEqual(costs["monthly_total"], 839.79, places=1)
        self.assertEqual(costs["potential_savings_monthly"], 553.66)

    def test_aws_remediation_cycle(self):
        """Test stopping/deleting AWS simulated resources and cost impacts."""
        # Remediate unattached EBS volume
        success, msg = simulator.remediate_resource("vol-078a9b12c34d56e7f")
        self.assertTrue(success)
        self.assertIn("DELETED", msg)
        
        resources = simulator.get_resources()
        vol = next(r for r in resources if r["id"] == "vol-078a9b12c34d56e7f")
        self.assertEqual(vol["status"], "DELETED")
        self.assertEqual(vol["potential_savings_monthly"], 0.0)

        # Check cost decreases
        costs = simulator.get_aws_costs()
        # 1.1504 - 0.0548 = 1.0956 / hour = ~26.29 / day
        self.assertAlmostEqual(costs["hourly_total"], 1.0956, places=3)

    # ==========================================================================
    # Forecaster Unit Tests
    # ==========================================================================
    def test_linear_regression(self):
        """Test helper regression function."""
        x = [1, 2, 3, 4, 5]
        y = [2, 4, 6, 8, 10]
        slope, intercept = forecaster.linear_regression(x, y)
        self.assertAlmostEqual(slope, 2.0)
        self.assertAlmostEqual(intercept, 0.0)

    def test_forecast_output(self):
        """Test forecast structure and arithmetic."""
        res = forecaster.generate_forecast(30, 20.0, 100.0)
        self.assertEqual(len(res["history_labels"]), 30)
        self.assertEqual(len(res["forecast_values"]), 30)
        self.assertTrue("total_forecasted_cost_30d" in res)
        self.assertGreater(res["total_forecasted_cost_30d"], 0)

    # ==========================================================================
    # Flask Endpoint API Tests
    # ==========================================================================
    def test_health_endpoint(self):
        """Test health status check."""
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertEqual(data["status"], "UP")

    def test_metrics_endpoint(self):
        """Test Prometheus metrics endpoint format."""
        response = self.client.get("/metrics")
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/plain", response.content_type)
        body = response.data.decode("utf-8")
        self.assertIn("finops_aws_daily_cost_dollars", body)
        self.assertIn("finops_total_daily_cost_dollars", body)

    def test_api_costs_summary(self):
        """Test combined costs summary API."""
        response = self.client.get("/api/v1/costs/summary")
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertTrue("aws_costs" in data)
        self.assertTrue("k8s_costs" in data)
        self.assertTrue("total_daily_cost" in data)
        self.assertEqual(data["budget_limit"], 500.0)

    def test_api_recommendations(self):
        """Test list of optimization recommendations."""
        response = self.client.get("/api/v1/recommendations")
        self.assertEqual(response.status_code, 200)
        recs = json.loads(response.data)
        self.assertGreater(len(recs), 0)
        # Should include AWS and Kubernetes recommendations
        providers = [r["provider"] for r in recs]
        self.assertIn("AWS", providers)
        self.assertIn("Kubernetes", providers)

    def test_api_remediate_aws(self):
        """Test API POST trigger for AWS resource optimization."""
        response = self.client.post(
            "/api/v1/remediate",
            data=json.dumps({"resource_id": "vol-078a9b12c34d56e7f"}),
            content_type="application/json"
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertTrue(data["success"])
        self.assertIn("remediate vol-078a9b12c34d56e7f", data["message"])

    @patch("main.subprocess.run")
    def test_api_remediate_k8s(self, mock_run):
        """Test API POST trigger for Kubernetes pod resizing (mocking kubectl)."""
        mock_run.return_value = MagicMock(returncode=0, stdout="patched deployment", stderr="")
        response = self.client.post(
            "/api/v1/remediate",
            data=json.dumps({"resource_id": "k8s-dep-product-catalog"}),
            content_type="application/json"
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertTrue(data["success"])
        self.assertIn("patched product-catalog", data["message"])

    def test_api_budget_management(self):
        """Test budget GET and POST limits update."""
        # GET
        res_get = self.client.get("/api/v1/budget")
        self.assertEqual(res_get.status_code, 200)
        data_get = json.loads(res_get.data)
        self.assertEqual(data_get["budget_limit"], 500.0)

        # POST
        res_post = self.client.post(
            "/api/v1/budget",
            data=json.dumps({"budget_limit": 250.0}),
            content_type="application/json"
        )
        self.assertEqual(res_post.status_code, 200)
        data_post = json.loads(res_post.data)
        self.assertTrue(data_post["success"])
        self.assertEqual(data_post["budget_limit"], 250.0)

        # Confirm update
        res_get2 = self.client.get("/api/v1/budget")
        self.assertEqual(json.loads(res_get2.data)["budget_limit"], 250.0)

if __name__ == "__main__":
    unittest.main()
