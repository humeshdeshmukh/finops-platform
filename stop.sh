#!/usr/bin/env bash

# ==============================================================================
# Aegis FinOps Cost Optimization Platform - Teardown Script
# ==============================================================================

# Terminal Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}======================================================================${NC}"
echo -e "${CYAN}       TEARING DOWN AEGIS FINOPS COST OPTIMIZATION PLATFORM           ${NC}"
echo -e "${CYAN}======================================================================${NC}"

# Define script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

# Helper function to print step headers
print_step() {
    echo -e "\n${BLUE}>>> [STEP] $1...${NC}"
}

# ------------------------------------------------------------------------------
# STEP 1: Delete FinOps Platform Manifests
# ------------------------------------------------------------------------------
print_step "1/4: Deleting custom FinOps Platform Deployments and ConfigMaps"
if [ -f kubernetes/finops-platform.yaml ]; then
    kubectl delete -f kubernetes/finops-platform.yaml --ignore-not-found=true
fi
if [ -f kubernetes/grafana-dashboard-configmap.yaml ]; then
    kubectl delete -f kubernetes/grafana-dashboard-configmap.yaml --ignore-not-found=true
fi
echo -e "${GREEN}[OK] FinOps platform manifests deleted.${NC}"

# ------------------------------------------------------------------------------
# STEP 2: Uninstall Kubecost
# ------------------------------------------------------------------------------
print_step "2/4: Uninstalling Kubecost Helm release"
if helm status kubecost -n kubecost &>/dev/null; then
    helm uninstall kubecost -n kubecost
    echo -e "${GREEN}[OK] Kubecost Helm release uninstalled.${NC}"
else
    echo -e "${YELLOW}Kubecost Helm release not found, skipping.${NC}"
fi

# ------------------------------------------------------------------------------
# STEP 3: Uninstall Kube-Prometheus-Stack
# ------------------------------------------------------------------------------
print_step "3/4: Uninstalling Kube-Prometheus-Stack Helm release"
if helm status prometheus-operator -n observability &>/dev/null; then
    helm uninstall prometheus-operator -n observability
    echo -e "${GREEN}[OK] Kube-Prometheus-Stack Helm release uninstalled.${NC}"
else
    echo -e "${YELLOW}Kube-Prometheus-Stack Helm release not found, skipping.${NC}"
  fi

# ------------------------------------------------------------------------------
# STEP 4: Cleaning up namespaces
# ------------------------------------------------------------------------------
print_step "4/4: Deleting kubecost Namespace remnants"
if kubectl get namespace kubecost &>/dev/null; then
    kubectl delete namespace kubecost --timeout=30s --ignore-not-found=true
fi
echo -e "${GREEN}[OK] Namespace cleanup completed.${NC}"

# Remove state file if any
rm -f /tmp/aws_simulator_state.json

echo -e "\n${GREEN}======================================================================${NC}"
echo -e "${GREEN}      TEARDOWN COMPLETED SUCCESSFULLY - CLUSTER IS CLEAN              ${NC}"
echo -e "${GREEN}======================================================================${NC}"
