import mongoose from "mongoose";
import bcrypt from "bcrypt";
const { Schema } = mongoose;
const testSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    username: {
      type: String,
    },
    password: {
      type: String,
      required: true,
    },
    confirmPassword: {
      type: String,
      required: true,
    },
    organization: {
      type: String,
      required: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    verificationToken: {
      type: String,
    },
    verificationTokenExpiry: {
      type: Date,
    },
    resetPasswordOTP: {
      type: String,
    },
    resetPasswordOTPExpiry: {
      type: Date,
    },
    isOtpVerified: {
      type: Boolean,
      default: false,
    },
    otpVerifiedAt: {
      type: Date,
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    status: {
      type: String,
      enum: ["active", "inactive", "banned"],
      default: "active",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isRemoved: {
      type: Boolean,
      default: false,
    },
    removedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

testSchema.pre("save", async function (next) {
  if (!this.isModified("password")) {
    return next();
  }
  try {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(this.password, salt);
    this.password = hashedPassword;

    this.confirmPassword = undefined;

    next();
  } catch (error) {
    next(error);
  }
});

testSchema.methods.checkPassword = async function (password) {
  try {
    return await bcrypt.compare(password, this.password);
  } catch (error) {
    throw new Error("Error comparing passwords");
  }
};
const messageSchema = new mongoose.Schema({
  userId: String,
  username: String,
  text: String,
  recipientId: String, // ID of the message recipient
  recipient: String, // Username of the message recipient
  time: Date,
  role: {
    type: String,
    enum: ["user", "admin"],
    default: "user",
  },
  status: {
    type: String,
    enum: ["sent", "delivered", "read"],
    default: "sent",
  },
});

// Define notification schema
const notificationSchema = new mongoose.Schema({
  message: {
    type: String,
    required: true,
  },
  userId: String,
  username: String,
  text: String,
  recipientId: String,
  recipientName: String,
  groupId: String, // For group messages
  groupName: String, // For group messages
  time: {
    type: Date,
    default: Date.now,
  },
  read: {
    type: Boolean,
    default: false,
  },
  type: {
    type: String,
    enum: ["abuse", "system", "general"],
    default: "general",
  },
});

export const AdminNotification = mongoose.model(
  "AdminNotification",
  notificationSchema
);
export const SmsMessage = mongoose.model("SmsMessage", messageSchema);
export const MessageModel = mongoose.model("SmsMessage", messageSchema);
export const Test = mongoose.model("Test", testSchema);

// Import Group models
import Group from "./models/group-model.js";
import GroupMessage from "./models/group-message-model.js";

export { Group, GroupMessage };
