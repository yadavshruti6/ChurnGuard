const { body } = require('express-validator');

const YES_NO = ['Yes', 'No'];
const YES_NO_NA = ['Yes', 'No', 'No internet service', 'No phone service'];

const customerValidators = (required = true) => {
  const req = (v) => (required ? v.notEmpty().withMessage('is required') : v.optional());
  return [
    req(body('name')).isString().trim().isLength({ min: 1, max: 120 }).withMessage('name must be 1-120 chars'),
    req(body('email')).isEmail().withMessage('a valid email is required').normalizeEmail(),
    body('company').optional().isString().trim().isLength({ max: 120 }),
    body('externalId').optional().isString().trim(),
    req(body('gender')).isIn(['Male', 'Female']).withMessage('gender must be Male or Female'),
    body('SeniorCitizen').optional().isInt({ min: 0, max: 1 }).toInt(),
    body('Partner').optional().isIn(YES_NO),
    body('Dependents').optional().isIn(YES_NO),
    req(body('tenure')).isInt({ min: 0, max: 200 }).withMessage('tenure must be 0-200 months').toInt(),
    body('PhoneService').optional().isIn(YES_NO),
    body('MultipleLines').optional().isIn(['Yes', 'No', 'No phone service']),
    body('InternetService').optional().isIn(['DSL', 'Fiber optic', 'No']),
    body('OnlineSecurity').optional().isIn(YES_NO_NA),
    body('OnlineBackup').optional().isIn(YES_NO_NA),
    body('DeviceProtection').optional().isIn(YES_NO_NA),
    body('TechSupport').optional().isIn(YES_NO_NA),
    body('StreamingTV').optional().isIn(YES_NO_NA),
    body('StreamingMovies').optional().isIn(YES_NO_NA),
    req(body('Contract')).isIn(['Month-to-month', 'One year', 'Two year']).withMessage('Contract must be Month-to-month, One year or Two year'),
    body('PaperlessBilling').optional().isIn(YES_NO),
    req(body('PaymentMethod')).isIn(['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)']),
    req(body('MonthlyCharges')).isFloat({ min: 0 }).withMessage('MonthlyCharges must be >= 0').toFloat(),
    body('TotalCharges').optional({ nullable: true }).isFloat({ min: 0 }).toFloat(),
    body('status').optional().isIn(['active', 'churned', 'at-risk']),
  ];
};

module.exports = { customerValidators };
