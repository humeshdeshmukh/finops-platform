import random

def linear_regression(x, y):
    """Perform simple linear regression using pure Python."""
    n = len(x)
    if n == 0:
        return 0, 0
    
    sum_x = sum(x)
    sum_y = sum(y)
    sum_xy = sum(val_x * val_y for val_x, val_y in zip(x, y))
    sum_xx = sum(val_x ** 2 for val_x in x)
    
    denominator = (n * sum_xx) - (sum_x ** 2)
    if denominator == 0:
        return 0, sum_y / n
        
    slope = ((n * sum_xy) - (sum_x * sum_y)) / denominator
    intercept = (sum_y - (slope * sum_x)) / n
    
    return slope, intercept

def generate_forecast(historical_days, current_daily_cost, potential_savings_monthly):
    """
    Generate 30 days of historical data and 30 days of forecast.
    
    If current_daily_cost is high (no remediation done), the historical trend
    will have a slight upward slope (organic growth of resource consumption).
    
    If remediation has been done, the slope will flatten or decrease.
    """
    random.seed(42) # Pin seed for stable historical generation
    
    # Generate historical data (30 days back to Day 0)
    # Let's assume there is some cost growth: e.g. starting at 85% of current cost and growing.
    # We add random daily noise to simulate cloud usage spikes.
    history_x = list(range(historical_days))
    history_y = []
    
    # We back-calculate from current daily cost
    # Growth rate: ~0.3% per day
    daily_growth_factor = 0.003
    
    for day in range(historical_days):
        days_from_current = historical_days - 1 - day
        # Base cost on that historical day
        base_cost = current_daily_cost / (1 + daily_growth_factor * days_from_current)
        # Add random noise (+/- 3%)
        noise_percent = random.uniform(-0.03, 0.03)
        day_cost = base_cost * (1 + noise_percent)
        history_y.append(round(day_cost, 2))
        
    # Fit regression line through historical data
    slope, intercept = linear_regression(history_x, history_y)
    
    # Generate forecasted data (Days 30 to 59)
    forecast_x = list(range(historical_days, historical_days + 30))
    forecast_y = []
    
    # If potential savings are zero, it means they ran remediation!
    # Let's adjust the projection slope. If they remediated, the cost dropped,
    # and the future growth is slower or stable.
    adjusted_slope = slope
    if potential_savings_monthly == 0:
        # Cost is optimized, growth is reduced
        adjusted_slope = slope * 0.25 # Flatten slope to 25% of original
        
    for day in forecast_x:
        # Calculate regression value
        predicted_cost = (adjusted_slope * day) + intercept
        
        # Ensure forecasted cost reflects the current daily cost as the starting point for forecasting,
        # transitioning from the last historical point.
        # We blend the regression line with the actual current cost to avoid jumps.
        blend_factor = (day - historical_days) / 30.0 # 0 at start of forecast, 1 at end
        # At start of forecast, cost should be close to current_daily_cost.
        # At end of forecast, it should follow the regression trend.
        cost = (1 - blend_factor) * current_daily_cost + blend_factor * predicted_cost
        
        # Add slight random noise (+/- 1%) to keep it realistic
        noise = random.uniform(-0.01, 0.01)
        forecast_y.append(round(cost * (1 + noise), 2))
        
    return {
        "history_labels": [f"Day -{historical_days - 1 - i}" for i in range(historical_days)],
        "history_values": history_y,
        "forecast_labels": [f"Day +{i + 1}" for i in range(30)],
        "forecast_values": forecast_y,
        "slope": round(adjusted_slope, 4),
        "total_forecasted_cost_30d": round(sum(forecast_y), 2)
    }
