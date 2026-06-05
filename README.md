# 🛡️ Aegis FinOps Cost Optimization Platform

[![Python](https://img.shields.io/badge/Python-3.11-blue.svg?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-v1.30-blue.svg?style=flat&logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![Helm](https://img.shields.io/badge/Helm-v3-blue.svg?style=flat&logo=helm&logoColor=white)](https://helm.sh/)
[![Prometheus](https://img.shields.io/badge/Prometheus-v2-orange.svg?style=flat&logo=prometheus&logoColor=white)](https://prometheus.io/)
[![Grafana](https://img.shields.io/badge/Grafana-v10-orange.svg?style=flat&logo=grafana&logoColor=white)](https://grafana.com/)
[![Kubecost](https://img.shields.io/badge/Kubecost-v2-green.svg?style=flat)](https://www.kubecost.com/)

The **Aegis FinOps Cost Optimization Platform** is a production-ready, cloud cost analytics and automated cost remediation system designed to manage and optimize infrastructure expenditures. It aggregates live Kubernetes workload costs (using **Kubecost**) and simulates complex AWS resource expenses (EC2, S3, RDS, EBS) in a unified cloud visibility platform.

---

## ✨ Features

*   **📱 Unified Cost Dashboard**: A premium, dark-mode glassmorphic dashboard tracking daily costs, monthly run-rates, potential savings, and budget limit thresholds.
*   **📈 Predictive Forecasting**: A Python-based machine learning linear regression forecaster that projects spending trends over the next 30 days based on historical usage and optimization events.
*   **⚠️ Budget Alerts**: Real-time evaluation of cumulative monthly costs against customizable budget limits with warning and critical UI alert transitions.
*   **⚡ Automated Remediation**: Real-time execution of mock AWS Lambda functions (to prune unattached volumes, stop idle compute, and apply lifecycle configurations) and live Kubernetes downscaling patches via the `kubectl` API.

---

## 🏗️ Architecture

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

## 📂 Directory Structure

```text
05-finops-platform/
├── Dockerfile                         # Multi-stage container image build
├── README.md                          # Platform documentation & manual
├── start.sh                           # Setup & bootstrap automation
├── stop.sh                            # Teardown & cleanup automation
├── app/
│   ├── main.py                        # Flask API server & controller
│   ├── aws_simulator.py               # AWS resource simulator state
│   ├── forecaster.py                  # Linear regression forecaster
│   ├── requirements.txt               # App dependencies (Flask, requests, prometheus_client, gunicorn)
│   └── static/
│       ├── index.html                 # Dashboard layout
│       ├── style.css                  # Custom styling (premium dark mode glassmorphism)
│       └── app.js                     # API bindings, event handlers & Chart.js engine
├── dashboards/
│   └── finops-dashboard.json          # Grafana dashboard definition
└── kubernetes/
    ├── finops-platform.yaml           # App deployment, NodePort Service & ServiceMonitor
    ├── kubecost-values.yaml           # Lightweight Kubecost Helm values
    ├── kube-prometheus-stack-values.yaml # Grafana datasources config
    └── grafana-dashboard-configmap.yaml # Imported Grafana dashboard
```

---

## 🔌 Unified REST API Specification

| Endpoint | Method | Description | Response Shape |
| --- | --- | --- | --- |
| `/api/v1/costs/summary` | `GET` | Retrieve daily, monthly, potential savings, and budget limit metrics. | JSON |
| `/api/v1/costs/breakdown` | `GET` | Get cloud expenditure grouped by category (Compute, Storage, Database, Network). | JSON |
| `/api/v1/recommendations` | `GET` | Get active optimization recommendations for wasteful resources. | JSON Array |
| `/api/v1/remediate` | `POST` | Execute AWS Lambda simulation or live K8s scaling patches. | JSON |
| `/api/v1/budget` | `GET`/`POST`| Fetch or update the threshold budget limit. | JSON |
| `/api/v1/forecast` | `GET` | Retrieve 30-day historical and 30-day forecasted spending data. | JSON |
| `/api/v1/reset` | `POST` | Reset all simulation states to default configurations. | JSON |

### Sample Response: `/api/v1/costs/summary`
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

---

## 🚀 Installation & Deployment

### Prerequisites
- A running local cluster with **Minikube**
- **Docker** and **Helm** installed

### Quick Start
To bootstrap the entire platform (including Prometheus, Grafana, Kubecost, and the Aegis FinOps Platform):
```bash
./start.sh
```

### Teardown
To remove all deployed manifests, Helm releases, and namespaces:
```bash
./stop.sh
```

---

## 🛠️ Troubleshooting & Debugging

### 1. Stuck Namespace Termination (`kubecost` stuck in `Terminating`)
When deleting namespaces during teardown, the `kubecost` namespace might hang in a `Terminating` status due to active finalizers or custom resources. 
- **Cause**: Kubernetes API server is waiting for sub-resources to clean up.
- **Resolution**: Let it complete (it usually terminates within 2 minutes) or force delete the namespace finalizers directly:
  ```bash
  # Check namespaces
  kubectl get ns
  
  # If stuck, edit finalizers (if necessary)
  kubectl get namespace kubecost -o json | jq '.spec.finalizers = []' | kubectl replace --raw "/api/v1/namespaces/kubecost/finalize" -f -
  ```

### 2. Static Asset Routes (Flask Asset Linking)
Flask by default handles static file routes via `/static/<filename>`.
- **Note**: Ensure all static links in [index.html](file:///my%20devops%20projects/05-finops-platform/app/static/index.html) route through the static subfolder (e.g., `static/style.css` and `static/app.js`), otherwise the browser will get a `404 Not Found` when requesting assets from the root.

---

## 🎯 Optimization Walkthrough

1. Open the **Aegis FinOps Web Dashboard** at `http://<minikube-ip>:30505` (use `minikube ip` to get your cluster IP).
2. Observe the current metrics. You will see active cost opportunities indicating monthly savings potential (e.g., `$148.76`).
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
