import Joi from "joi";

// Validation schema for creating a new group
export const createGroupValidation = (data) => {
  const schema = Joi.object({
    name: Joi.string().trim().min(3).max(50).required().messages({
      "string.empty": "Group name is required",
      "string.min": "Group name must be at least 3 characters long",
      "string.max": "Group name cannot exceed 50 characters",
    }),
    description: Joi.string().allow("").max(200).messages({
      "string.max": "Description cannot exceed 200 characters",
    }),
    members: Joi.array()
      .items(
        Joi.string().trim().min(1).messages({
          "string.empty": "Member ID cannot be empty",
          "string.base": "Each member must be a valid user ID string",
          "any.required": "Member ID is required",
        })
      )
      .optional()
      .max(50)
      .messages({
        "array.base": "Members must be an array of user IDs",
        "array.max": "Cannot add more than 50 members at once",
      }),
  });

  return schema.validate(data);
};

// Validation schema for adding a member to a group
export const addGroupMemberValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    userId: Joi.string().required().messages({
      "string.empty": "User ID is required",
    }),
  });

  return schema.validate(data);
};

// Validation schema for removing a member from a group
export const removeGroupMemberValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    userId: Joi.string().required().messages({
      "string.empty": "User ID is required",
    }),
  });

  return schema.validate(data);
};

// Validation schema for updating a member's role
export const updateMemberRoleValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    userId: Joi.string().required().messages({
      "string.empty": "User ID is required",
    }),
    role: Joi.string().valid("admin", "member").required().messages({
      "string.empty": "Role is required",
      "any.only": "Role must be either 'admin' or 'member'",
    }),
  });

  return schema.validate(data);
};

// Validation schema for sending a group message
export const sendGroupMessageValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    text: Joi.string().trim().required().messages({
      "string.empty": "Message text is required",
    }),
  });

  return schema.validate(data);
};

// Validation schema for leaving a group
export const leaveGroupValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
  });

  return schema.validate(data);
};

// Validation schema for deleting a group
export const deleteGroupValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
  });

  return schema.validate(data);
};

// Validation schema for renaming a group
export const renameGroupValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    name: Joi.string().trim().min(3).max(50).required().messages({
      "string.empty": "Group name is required",
      "string.min": "Group name must be at least 3 characters long",
      "string.max": "Group name cannot exceed 50 characters",
    }),
  });

  return schema.validate(data);
};

// Validation schema for transferring group ownership
export const transferOwnershipValidation = (data) => {
  const schema = Joi.object({
    groupId: Joi.string().required().messages({
      "string.empty": "Group ID is required",
    }),
    newOwnerId: Joi.string().required().messages({
      "string.empty": "New owner ID is required",
    }),
  });

  return schema.validate(data);
};
