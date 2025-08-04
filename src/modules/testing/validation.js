import Joi from "joi";

export const signupValidation = (test) => {
  const schema = Joi.object({
    name: Joi.string().required(),
    email: Joi.string().email().required(),
    username: Joi.string().optional(),
    password: Joi.string().min(6).required(),
    confirmPassword: Joi.string().valid(Joi.ref("password")).required(),
    organization: Joi.string().required(),
  });

  return schema.validate(test);
};
export const loginValidation = (data) => {
  const schema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required(),
  });
  return schema.validate(data);
};
export const forgotPasswordValidation = (data) => {
  const schema = Joi.object({
    email: Joi.string().email().required(),
  });
  return schema.validate(data);
};
export const resetPasswordValidation = (data) => {
  const schema = Joi.object({
    userId: Joi.string().required(),
    token: Joi.string().required(),
    newPassword: Joi.string().min(6).required(),
    confirmPassword: Joi.ref("newPassword"),
  });

  return schema.validate(data);
};
export const banUserValidation = (data) => {
  const schema = Joi.object({
    userId: Joi.string().required().messages({
      "string.empty": "User ID is required",
      "any.required": "User ID is required",
    }),
  });
  return schema.validate(data);
};

export const unbanUserValidation = (data) => {
  const schema = Joi.object({
    userId: Joi.string().required().messages({
      "string.empty": "User ID is required",
      "any.required": "User ID is required",
    }),
  });
  return schema.validate(data);
};
