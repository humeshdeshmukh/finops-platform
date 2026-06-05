# Aegis FinOps Cost Optimization Platform

The **Aegis FinOps Cost Optimization Platform** is a production-ready, cloud cost analytics and automatic optimization system designed to manage and optimize infrastructure expenditures. It integrates live Kubernetes workload costs (using **Kubecost**) and models complex AWS resource expenses (EC2, S3, RDS, EBS) in a unified cloud visibility platform.

Features include:
1. **Unified Cost Dashboard**: A modern, dark-mode glassmorphic dashboard tracking daily costs, monthly run-rates, potential savings, and budget limit status.
2. **Predictive Forecasting**: A Python-based machine learning linear regression forecaster that projects spending over the next 30 days based on historical usage and optimization events.
3. **Budget Alerts**: Real-time checking of current costs against customizable monthly budget thresholds.
4. **Remediation Execution**: Interactive simulation of AWS Lambda functions to stop under-utilized instances, prune unattached resources, and patch over-provisioned Kubernetes resource request metrics.

---

## Architecture Diagram

```text
               +--------------------------------------+
               |        Unified Web Dashboard         |
               | (Glassmorphic HTML/CSS + Chart.js)   |
               +------------------+-------------------+
                                  |
                                  | HTTP APIs
                                  v
               +------------------+-------------------+
               |        FinOps Flask Controller       |
               |             (Python 3.11)            |
               +--------+--------------------+--------+
                        |                    |
       Kubecost API     |                    | Subprocess
  +---------------------+                    +----------------------+
  |                                                                 |
  v                                                                 v
+------------------+                                      +---------+----------+
|  Kubecost Pods   |                                      | Kubernetes API     |
| (K8s Namespace   |                                      | (kubectl patch     |
|   Allocations)   |                                      | product-catalog)   |
+--------+---------+                                      +---------+----------+
         |                                                          |
         | Scrapes                                                  | Resizes
         v                                                          v
+--------+---------+                                      +---------+----------+
|  Prometheus VM   | <------------------------------------|  Product Catalog   |
| (Metric Storage) |            Custom Metrics            |    Deployment      |
+--------+---------+             (/metrics API)           +--------------------+
         |
         | Queries
         v
+--------+---------+
|     Grafana      |
|  (Visualization) |
+------------------+
```

---

## Core Components

1. **Kubecost Integration**: Automatically tracks compute, RAM, storage, and network namespaces inside the Minikube cluster and calculates actual node costs based on hourly rate pricing structures.
2. **AWS Simulator (`aws_simulator.py`)**: Models a realistic cloud environment with under-utilized EC2 machines, unattached storage volumes, idle databases, and buckets missing object lifecycle transitions.
3. **Forecasting Engine (`forecaster.py`)**: Computes regression slopes over daily data points and forecasts cumulative next-month costs, responding dynamically to optimization events (e.g. flattening the curve after remediation is applied).
4. **Lambda Remediation Console**: Simulated console tracking execution events of AWS Lambda scripts, detailing actual resource cleanup, volume deletion, and deployment edits.

---

## Directory Structure

```text
05-finops-platform/
├── Dockerfile                         # Multi-stage image build
├── README.md                          # Platform documentation
├── start.sh                           # Setup & bootstrap automation
├── stop.sh                            # Teardown & cleanup automation
├── app/
│   ├── main.py                        # Flask API & controller
│   ├── aws_simulator.py               # AWS resource simulator
│   ├── forecaster.py                  # Linear regression forecaster
│   ├── requirements.txt               # App dependencies
│   └── static/
│       ├── index.html                 # Dashboard layout
│       ├── style.css                  # Custom styling (glassmorphism)
│       └── app.js                     # API bindings & Chart.js grapher
├── dashboards/
│   └── finops-dashboard.json          # Grafana dashboard definition
└── kubernetes/
    ├── finops-platform.yaml           # App deployment & ServiceMonitor
    ├── kubecost-values.yaml           # Lightweight Kubecost Helm values
    ├── kube-prometheus-stack-values.yaml # Grafana datasources config
    └── grafana-dashboard-configmap.yaml # Imported Grafana dashboard
```

---

## Unified REST API Specification

### 1. Cost Summary
* **Endpoint**: `/api/v1/costs/summary`
* **Method**: `GET`
* **Response**:
  ```json
  {
    "aws_costs": {
      "daily_total": 0.96,
      "hourly_total": 0.04,
      "monthly_total": 29.08,
      "potential_savings_monthly": 133.76
    },
    "k8s_costs": {
      "daily_total": 5.30,
      "monthly_total": 159.00,
      "is_real": false
    },
    "total_daily_cost": 6.26,
    "total_monthly_cost": 188.08,
    "potential_savings_monthly": 148.76,
    "budget_limit": 500.00,
    "budget_exceeded": false
  }
  ```

### 2. Optimization Recommendations
* **Endpoint**: `/api/v1/recommendations`
* **Method**: `GET`
* **Response**: List of items containing: resource ID, provider, potential savings, waste reason, and remediation action.

### 3. Trigger Remediation
* **Endpoint**: `/api/v1/remediate`
* **Method**: `POST`
* **Payload**: `{"resource_id": "vol-078a9b12c34d56e7f"}`
* **Response**: Action logs and new state mapping.

### 4. Forecast Spending
* **Endpoint**: `/api/v1/forecast`
* **Method**: `GET`
* **Response**: Historical trend values paired with 30-day forecasted points and regression metrics.

---

## Installation & Deployment

### Quick Start
To bootstrap the entire platform (Prometheus, Grafana, Kubecost, and the Aegis FinOps Platform):
```bash
./start.sh
```

### Teardown
To remove all platform installations and return the cluster to its original state:
```bash
./stop.sh
```

---

## Optimization Walkthrough (Demonstration)

1. Open the **Aegis FinOps Web Dashboard** at `http://<minikube-ip>:30505`.
2. Observe the current metrics. You will see active cost opportunities indicating monthly savings potential (e.g. `$148.76`).
3. Set the monthly budget limit using the slider to `$150`. Click **Apply Budget Limit**. Since the projected monthly cost is around `$188`, you will see the **Budget Status** instantly change to a glowing red **BUDGET EXCEEDED** state.
4. Locate the **Active Cost Optimization Recommendations** panel.
5. Click **Delete Volume** for the orphaned EBS Volume (`temp-backup-volume`).
   - Observe the **Mock AWS Lambda Execution Console**. You will see:
     `[LAMBDA] execution success! Log: Successfully executed lambda function to remediate vol-078a9b12c34d56e7f`
   - The card will disable and transition to a resolved state.
   - The projected cost will decrease, and potential savings will drop.
6. Click **Resize Requests** for the Kubernetes `product-catalog` deployment.
   - The Flask app will run a live `kubectl patch` command to reduce the CPU/Memory requests of the `product-catalog` deployment.
   - You will see the pod automatically redeploy with optimized requests.
7. Remediate other wasteful resources. Once potential savings reach `$0.00`, the projected monthly cost will drop below the budget limit, returning the dashboard alert to a green **WITHIN BUDGET** status.
8. View the **30-Day Cost Forecast** chart. You will notice that the projected dashed line has flattened significantly, visualizing the long-term impact of FinOps optimization.
9. Open **Grafana** at `http://<minikube-ip>:32000` (User: `admin`/Pass: `admin`) and inspect the **FinOps Cloud Cost Optimization Dashboard** to see the custom metrics scraped in real-time by Prometheus.
