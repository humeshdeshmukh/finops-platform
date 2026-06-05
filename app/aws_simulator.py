import json
import os
import random

# File to persist state across application restarts if desired
STATE_FILE = "/tmp/aws_simulator_state.json"

class AWSSimulator:
    def __init__(self):
        self.load_state()

    def get_default_resources(self):
        return [
            {
                "id": "i-0fa12c34a56b78d9e",
                "type": "EC2 Instance",
                "name": "dev-web-server",
                "details": "t3.large (2 vCPU, 8 GiB RAM)",
                "region": "us-east-1",
                "cost_per_hour": 0.0832,
                "status": "RUNNING",
                "utilization": {
                    "cpu": 1.2,
                    "memory": 24.5,
                    "network": "low"
                },
                "waste_reason": "Average CPU utilization < 2% for the last 30 days.",
                "potential_savings_monthly": 59.90,
                "remediation_action": "stop"
            },
            {
                "id": "i-0ab98d76c54e32f1a",
                "type": "EC2 Instance",
                "name": "prod-api-server",
                "details": "m5.xlarge (4 vCPU, 16 GiB RAM)",
                "region": "us-west-2",
                "cost_per_hour": 0.192,
                "status": "RUNNING",
                "utilization": {
                    "cpu": 72.8,
                    "memory": 68.1,
                    "network": "high"
                },
                "waste_reason": "",
                "potential_savings_monthly": 0.00,
                "remediation_action": ""
            },
            {
                "id": "vol-078a9b12c34d56e7f",
                "type": "EBS Volume",
                "name": "temp-backup-volume",
                "details": "500 GiB gp3 SSD",
                "region": "us-east-1",
                "cost_per_hour": 0.0548,  # ~$40/month
                "status": "UNATTACHED",
                "utilization": {
                    "iops": 0,
                    "throughput": 0
                },
                "waste_reason": "Orphaned EBS volume, unattached from any instance for 14+ days.",
                "potential_savings_monthly": 39.46,
                "remediation_action": "delete"
            },
            {
                "id": "db-prod-replica",
                "type": "RDS DB Instance",
                "name": "analytics-replica-db",
                "details": "db.r5.xlarge (4 vCPU, 32 GiB RAM)",
                "region": "us-east-1",
                "cost_per_hour": 0.50,  # ~$360/month
                "status": "RUNNING",
                "utilization": {
                    "connections": 0,
                    "cpu": 0.5
                },
                "waste_reason": "Zero active database connections for 7 consecutive days.",
                "potential_savings_monthly": 360.00,
                "remediation_action": "stop"
            },
            {
                "id": "s3-company-logs-archive",
                "type": "S3 Bucket",
                "name": "company-logs-archive",
                "details": "10.2 TB Standard Storage",
                "region": "us-east-1",
                "cost_per_hour": 0.3204,  # ~$230.70/month
                "status": "ACTIVE",
                "utilization": {
                    "active_objects": "1.2M",
                    "noncurrent_objects": "820K (4.1 TB)"
                },
                "waste_reason": "Contains 4.1 TB of non-current versions. Lifecycle policy is missing.",
                "potential_savings_monthly": 94.30,  # Savings from transition to Glacier Deep Archive
                "remediation_action": "apply_lifecycle"
            }
        ]

    def load_state(self):
        if os.path.exists(STATE_FILE):
            try:
                with open(STATE_FILE, 'r') as f:
                    self.resources = json.load(f)
                    return
            except Exception:
                pass
        self.resources = self.get_default_resources()
        self.save_state()

    def save_state(self):
        try:
            with open(STATE_FILE, 'w') as f:
                json.dump(self.resources, f, indent=2)
        except Exception:
            pass

    def get_resources(self):
        return self.resources

    def get_aws_costs(self):
        """Calculate total AWS hourly and daily costs based on resource statuses."""
        hourly_total = 0.0
        potential_savings_monthly = 0.0
        
        for res in self.resources:
            status = res["status"]
            # Stopped or deleted resources do not generate costs (or generate reduced costs)
            if status == "RUNNING" or status == "ACTIVE":
                hourly_total += res["cost_per_hour"]
                potential_savings_monthly += res.get("potential_savings_monthly", 0.0)
            elif status == "UNATTACHED":
                # Unattached volumes still cost money until deleted
                hourly_total += res["cost_per_hour"]
                potential_savings_monthly += res.get("potential_savings_monthly", 0.0)
            elif status == "STOPPED":
                # Stopped EC2/RDS usually cost only storage, let's say 10% of standard cost
                hourly_total += res["cost_per_hour"] * 0.10
            elif status == "DELETED" or status == "CLEANED_UP":
                # Deleted resources cost nothing
                pass
            elif status == "OPTIMIZED":
                # Optimized S3 bucket (lifecycle policy applied) reduces cost by potential savings
                optimized_monthly = res["potential_savings_monthly"]
                standard_monthly = res["cost_per_hour"] * 730
                new_monthly = standard_monthly - optimized_monthly
                hourly_total += new_monthly / 730

        daily_total = hourly_total * 24
        monthly_total = hourly_total * 730
        
        return {
            "hourly_total": round(hourly_total, 4),
            "daily_total": round(daily_total, 2),
            "monthly_total": round(monthly_total, 2),
            "potential_savings_monthly": round(potential_savings_monthly, 2)
        }

    def remediate_resource(self, resource_id):
        """Simulate an AWS Lambda function running to clean up or optimize a resource."""
        for res in self.resources:
            if res["id"] == resource_id:
                action = res["remediation_action"]
                if not action:
                    return False, "Resource does not require optimization"
                
                old_status = res["status"]
                
                if action == "stop":
                    res["status"] = "STOPPED"
                    res["waste_reason"] = "Remediated: Resource stopped to prevent idle cost."
                    res["potential_savings_monthly"] = 0.0
                elif action == "delete":
                    res["status"] = "DELETED"
                    res["waste_reason"] = "Remediated: Unattached volume deleted."
                    res["potential_savings_monthly"] = 0.0
                elif action == "apply_lifecycle":
                    res["status"] = "OPTIMIZED"
                    res["waste_reason"] = "Remediated: S3 Lifecycle policy applied to transition non-current objects to Deep Archive."
                    res["potential_savings_monthly"] = 0.0
                
                self.save_state()
                return True, f"Successfully executed lambda function to remediate {resource_id} (Status: {old_status} -> {res['status']})"
        
        return False, "Resource not found"

    def reset_simulation(self):
        """Reset the simulation back to default wasteful states."""
        self.resources = self.get_default_resources()
        self.save_state()
        return True, "Simulation state reset successfully."
