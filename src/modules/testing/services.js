import { Test } from "./model.js";
import bcrypt from "bcrypt";

const findUserByEmail = async (email) => {
  return await Test.findOne({ email });
};
const updateUserById = async (id, update) => {
  return await Test.findByIdAndUpdate(id, update, { new: true });
};
const createUser = async ({
  name,
  email,
  password,
  confirmPassword,
  organization,
  role,
  verificationToken,
  verificationTokenExpiry,
}) => {
  const username = email.split("@")[0] || `user_${Date.now()}`;

  const user = new Test({
    name,
    email,
    username,
    password,
    confirmPassword,
    organization,
    role,
    verificationToken,
    verificationTokenExpiry,
    isVerified: false, // Initially not verified
  });
  return await user.save();
};
const comparePassword = async (inputPassword, storedHashedPassword) => {
  return await bcrypt.compare(inputPassword, storedHashedPassword);
};

const updateVerificationStatus = async (userId) => {
  return await Test.findByIdAndUpdate(
    userId,
    { isVerified: true },
    { new: true, runValidators: false } // Added runValidators: false to skip validation
  );
};

const storeResetPasswordOTP = async (userId, otp) => {
  // Set expiry for 10 minutes
  const expiry = new Date();
  expiry.setMinutes(expiry.getMinutes() + 10);

  return await Test.findByIdAndUpdate(
    userId,
    {
      resetPasswordOTP: otp,
      resetPasswordOTPExpiry: expiry,
    },
    { new: true, runValidators: false } // Added runValidators: false to skip validation
  );
};

const verifyOTP = async (userId, otp) => {
  const user = await Test.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  if (user.resetPasswordOTP !== otp) {
    throw new Error("Invalid OTP");
  }

  if (user.resetPasswordOTPExpiry < new Date()) {
    throw new Error("OTP has expired");
  }

  return user;
};

// Mark user as OTP verified for password reset
const markOtpVerified = async (userId) => {
  return await Test.findByIdAndUpdate(
    userId,
    {
      isOtpVerified: true,
      otpVerifiedAt: new Date(),
    },
    { new: true, runValidators: false }
  );
};

const resetPassword = async (userId, newPassword) => {
  // Hash the new password
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  return await Test.findByIdAndUpdate(
    userId,
    {
      password: hashedPassword,
      resetPasswordOTP: null,
      resetPasswordOTPExpiry: null,
      isOtpVerified: false,
      otpVerifiedAt: null,
    },
    { new: true, runValidators: false } // Added runValidators: false to skip validation
  );
};

// Get all users
const getAllUsers = async () => {
  return await Test.find();
};

// Update user status (active, inactive, banned)
const updateUserStatus = async (userId, status) => {
  if (!["active", "inactive", "banned"].includes(status)) {
    throw new Error("Invalid status value");
  }

  return await Test.findByIdAndUpdate(
    userId,
    { status },
    { new: true, runValidators: true }
  );
};

// Get all online users
const getOnlineUsers = async () => {
  return await Test.find({ status: "active" });
};

// Get user by ID
const findUserById = async (userId) => {
  return await Test.findById(userId);
};

// Store email verification token
const storeVerificationToken = async (userId, token) => {
  // Set expiry for 1 hour
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1);

  return await Test.findByIdAndUpdate(
    userId,
    {
      verificationToken: token,
      verificationTokenExpiry: expiry,
    },
    { new: true, runValidators: false }
  );
};

// Verify email with token
const verifyEmailWithToken = async (userId, token) => {
  const user = await Test.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  if (user.verificationToken !== token) {
    throw new Error("Invalid verification token");
  }

  if (user.verificationTokenExpiry < new Date()) {
    throw new Error("Verification token has expired");
  }

  // Update user as verified
  return await Test.findByIdAndUpdate(
    userId,
    {
      isVerified: true,
      verificationToken: null,
      verificationTokenExpiry: null,
    },
    { new: true, runValidators: false }
  );
};

// Delete user from database
const deleteUser = async (userId) => {
  return await Test.findByIdAndDelete(userId);
};

// Clean up user data from groups and messages when user is deleted
const cleanupUserData = async (userId) => {
  try {
    // Import models
    const { default: Group } = await import("./models/group-model.js");
    const { default: GroupMessage } = await import(
      "./models/group-message-model.js"
    );
    const { default: DirectMessage } = await import(
      "./models/direct-message-model.js"
    );

    // Remove user from all groups they are members of
    await Group.updateMany(
      { "members.userId": userId },
      { $pull: { members: { userId } } }
    );

    // For groups where user was the creator, either delete the group or transfer ownership
    const createdGroups = await Group.find({ creator: userId });
    for (const group of createdGroups) {
      if (group.members.length > 0) {
        // Transfer ownership to the first admin, or first member if no admins
        const firstAdmin = group.members.find(
          (member) => member.role === "admin"
        );
        const newOwner = firstAdmin || group.members[0];

        if (newOwner) {
          group.creator = newOwner.userId;
          newOwner.role = "admin"; // Ensure new owner is admin
          await group.save();
        }
      } else {
        // No members left, delete the group
        await Group.findByIdAndDelete(group._id);
        // Also delete all messages in this group
        await GroupMessage.deleteMany({ groupId: group._id });
      }
    }

    // Delete all group messages sent by this user
    await GroupMessage.deleteMany({ senderId: userId });

    // Delete all direct messages sent by or to this user
    await DirectMessage.deleteMany({
      $or: [{ senderId: userId }, { receiverId: userId }],
    });

    console.log(`Cleaned up data for user ${userId}`);
  } catch (error) {
    console.error("Error cleaning up user data:", error);
    throw error;
  }
};

// Toggle user role between user and admin
const toggleUserRole = async (userId) => {
  const user = await Test.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  // Toggle role: if user is admin, make them user, and vice versa
  const newRole = user.role === "admin" ? "user" : "admin";

  return await Test.findByIdAndUpdate(
    userId,
    { role: newRole },
    { new: true, runValidators: false }
  ).select("-password -confirmPassword -resetPasswordOTP -verificationToken");
};

export default {
  findUserByEmail,
  createUser,
  comparePassword,
  updateVerificationStatus,
  storeResetPasswordOTP,
  verifyOTP,
  markOtpVerified,
  resetPassword,
  getAllUsers,
  updateUserStatus,
  getOnlineUsers,
  findUserById,
  storeVerificationToken,
  verifyEmailWithToken,
  updateUserById,
  deleteUser,
  cleanupUserData,
  toggleUserRole,
};
