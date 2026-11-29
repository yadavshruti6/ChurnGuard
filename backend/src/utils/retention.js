// Suggested retention playbook, derived from a customer's actual top churn
// factors and feature values — no invented drivers, only rule-based mapping
// from the factors the ML service actually returned.

function suggestActions(customer, prediction) {
  const factors = (prediction && prediction.topFactors) || [];
  const names = new Set(factors.map((f) => f.feature));
  const suggestions = [];
  const add = (title, description) => {
    if (!suggestions.some((s) => s.title === title)) suggestions.push({ title, description, source: 'suggested' });
  };

  if (customer.Contract === 'Month-to-month' && customer.riskLevel === 'high') {
    add('Offer annual-plan discount', 'Customer is on a month-to-month contract with high churn risk — offer a discounted 12-month plan to lock in commitment.');
  }
  if (names.has('Contract') || customer.Contract === 'Month-to-month') {
    add('Propose a longer-term contract', 'Month-to-month billing is a top churn driver for this customer — discuss One year / Two year options with an incentive.');
  }
  if (names.has('TechSupport') && customer.TechSupport === 'No') {
    add('Offer priority support trial', 'Customer has no TechSupport — offer a free priority-support trial and a proactive onboarding call.');
  }
  if (names.has('OnlineSecurity') && customer.OnlineSecurity === 'No') {
    add('Bundle OnlineSecurity add-on', 'Customer lacks OnlineSecurity — offer it free for 3 months as a retention perk.');
  }
  if (names.has('tenure') && customer.tenure <= 6) {
    add('Run new-customer onboarding check-in', 'Low tenure is a churn driver — schedule a success-manager check-in in the first 30 days.');
  }
  if (names.has('MonthlyCharges') && customer.MonthlyCharges >= 70) {
    add('Review pricing / offer loyalty discount', 'High monthly charges are a churn driver — review the plan fit and offer a loyalty discount.');
  }
  if (names.has('PaymentMethod') && customer.PaymentMethod === 'Electronic check') {
    add('Move to automatic payment', 'Electronic-check payment is a churn driver — offer autopay with a small incentive.');
  }
  if (names.has('InternetService') && customer.InternetService === 'Fiber optic') {
    add('Check service quality on Fiber plan', 'Fiber-optic customers churn more in this segment — proactively check service quality and resolve open issues.');
  }
  if (!suggestions.length) {
    add('Schedule a customer-success check-in', 'No single dominant driver — a regular success check-in is the safest retention step.');
  }
  return suggestions;
}

module.exports = { suggestActions };
