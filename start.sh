#!/usr/bin/env bash

# ==============================================================================
# Aegis FinOps Cost Optimization Platform - Start Script
# ==============================================================================

set -e

# Terminal Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}======================================================================${NC}"
echo -e "${CYAN}       BOOTSTRAPPING AEGIS FINOPS COST OPTIMIZATION PLATFORM          ${NC}"
echo -e "${CYAN}======================================================================${NC}"

# Define script and project directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

# Helper function to print step headers
print_step() {
    echo -e "\n${BLUE}>>> [STEP] $1...${NC}"
}

# ------------------------------------------------------------------------------
# STEP 1: Create Namespaces
# ------------------------------------------------------------------------------
print_step "1/7: Creating Namespaces"
kubectl create namespace observability --dry-run=client -o yaml | kubectl apply -f -
kubectl create namespace kubecost --dry-run=client -o yaml | kubectl apply -f -
echo -e "${GREEN}[OK] Namespaces 'observability' and 'kubecost' are ready.${NC}"

# ------------------------------------------------------------------------------
# STEP 2: Configure Helm Repositories
# ------------------------------------------------------------------------------
print_step "2/7: Configuring Helm Repositories"
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add kubecost https://kubecost.github.io/cost-analyzer/
helm repo update
echo -e "${GREEN}[OK] Helm repositories updated successfully.${NC}"

# ------------------------------------------------------------------------------
# STEP 3: Deploy Kube-Prometheus-Stack (Prometheus & Grafana)
# ------------------------------------------------------------------------------
print_step "3/7: Installing Kube-Prometheus-Stack (Prometheus + Grafana)"
helm upgrade --install prometheus-operator prometheus-community/kube-prometheus-stack \
    --namespace observability \
    -f kubernetes/kube-prometheus-stack-values.yaml \
    --wait
echo -e "${GREEN}[OK] Kube-Prometheus-Stack deployed successfully.${NC}"

# ------------------------------------------------------------------------------
# STEP 4: Deploy Kubecost
# ------------------------------------------------------------------------------
print_step "4/7: Installing Kubecost (Resource Cost Analysis)"
helm upgrade --install kubecost kubecost/cost-analyzer \
    --namespace kubecost \
    --version 2.8.6 \
    -f kubernetes/kubecost-values.yaml
echo -e "${GREEN}[OK] Kubecost deployed successfully.${NC}"

# ------------------------------------------------------------------------------
# STEP 5: Build FinOps Platform Docker Image
# ------------------------------------------------------------------------------
print_step "5/7: Building FinOps Platform Docker Image"
echo -e "${YELLOW}Building Docker Image 'finops-platform:latest'...${NC}"
docker build -t finops-platform:latest .

echo -e "${YELLOW}Loading 'finops-platform:latest' into Minikube...${NC}"
minikube image load finops-platform:latest
echo -e "${GREEN}[OK] Docker image successfully loaded into Minikube.${NC}"

# ------------------------------------------------------------------------------
# STEP 6: Deploy FinOps Platform & Apply Dashboards
# ------------------------------------------------------------------------------
print_step "6/7: Deploying FinOps Platform and Provisioning Grafana Dashboard"
kubectl apply -f kubernetes/finops-platform.yaml
kubectl apply -f kubernetes/grafana-dashboard-configmap.yaml
echo -e "${GREEN}[OK] FinOps platform manifests applied and dashboard ConfigMap imported.${NC}"

# ------------------------------------------------------------------------------
# STEP 7: Rollout Verification
# ------------------------------------------------------------------------------
print_step "7/7: Verifying Rollout Status"
echo -e "${YELLOW}Waiting for finops-platform deployment to become ready...${NC}"
kubectl rollout status deployment/finops-platform -n observability --timeout=90s

# Get Minikube IP
MINIKUBE_IP=$(minikube ip)
FINOPS_URL="http://${MINIKUBE_IP}:30505"
GRAFANA_URL="http://${MINIKUBE_IP}:32000"

echo -e "\n${GREEN}======================================================================${NC}"
echo -e "${GREEN}      AEGIS FINOPS PLATFORM DEPLOYED COMPLETED SUCCESSFULLY           ${NC}"
echo -e "${GREEN}======================================================================${NC}"

echo -e "\n${YELLOW}Service Endpoints & Credentials:${NC}"
echo -e "----------------------------------------------------------------------"
echo -e "${CYAN}1. Aegis FinOps Web Dashboard (Primary UI)${NC}"
echo -e "   - Access URL: ${FINOPS_URL}"
echo -e "   - Direct Command: minikube service finops-platform -n observability --url"
echo -e "   - Or run: kubectl port-forward svc/finops-platform 5005:5005 -n observability"

echo -e "\n${CYAN}2. Grafana Console (FinOps Analytics Dashboards)${NC}"
echo -e "   - Access URL: ${GRAFANA_URL}"
echo -e "   - User: admin / Pass: admin"
echo -e "   - Target Dashboard: 'FinOps Cloud Cost Optimization Dashboard'"
echo -e "   - Or run: kubectl port-forward svc/prometheus-operator-grafana 8080:80 -n observability"

echo -e "\n${CYAN}3. Kubecost Dashboard (Kubernetes Costs)${NC}"
echo -e "   - Run: kubectl port-forward svc/kubecost-cost-analyzer 9090:9090 -n kubecost (then visit http://localhost:9090)"
echo -e "----------------------------------------------------------------------\n"
