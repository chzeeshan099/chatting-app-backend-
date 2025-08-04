import {
  signupValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  banUserValidation,
  unbanUserValidation,
} from "./validation.js";
import testingServices from "./services.js";
import jwt from "jsonwebtoken";
import { config } from "../../config/index.js";
const signup = async (req, res) => {
  try {
    const validation = await signupValidation(req.body);
    if (validation.error) {
      return res
        .status(400)
        .json({ message: validation.error.details[0].message });
    }

    const { name, email, password, confirmPassword, organization, role } =
      req.body;

    const existingUser = await testingServices.findUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Import and generate verification token
    const { generateVerificationToken, sendVerificationEmail } = await import(
      "../../utils/nodemailer.js"
    );
    const token = generateVerificationToken();

    // Set token expiry to 1 hour from now
    const verificationTokenExpiry = new Date();
    verificationTokenExpiry.setHours(verificationTokenExpiry.getHours() + 1);

    const newUser = await testingServices.createUser({
      name,
      email,
      password,
      confirmPassword,
      organization,
      role,
      verificationToken: token,
      verificationTokenExpiry,
    });

    // Send verification email
    await sendVerificationEmail(email, newUser._id, token);

    res.status(201).json({
      message:
        "User created successfully. Please check your email for verification link.",
      user: newUser,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

const login = async (req, res) => {
  try {
    const validation = loginValidation(req.body);
    if (validation.error) {
      return res
        .status(400)
        .json({ message: validation.error.details[0].message });
    }

    const { email, password } = req.body;

    const existingUser = await testingServices.findUserByEmail(email);
    if (!existingUser) {
      return res.status(400).json({ message: "User not found " });
    } // Check if email is verified
    if (!existingUser.isVerified) {
      return res.status(401).json({
        message: "Please verify your email before logging in",
        needsVerification: true,
        email: existingUser.email,
      });
    }

    // Check if user is removed or banned
    if (existingUser.status === "banned" || existingUser.isRemoved) {
      return res.status(403).json({
        message:
          "Your account has been removed or deactivated. Please contact support.",
      });
    }

    const isPasswordValid = await testingServices.comparePassword(
      password,
      existingUser.password
    );
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: existingUser.id, email: existingUser.email },
      "your_jwt_secret",
      { expiresIn: "1h" }
    );
    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: existingUser.id,
        email: existingUser.email,
        isVerified: true,
        username: existingUser.username,
        role: existingUser.role,
      },
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// Forgot Password - Send OTP to email
const forgotPassword = async (req, res) => {
  try {
    // 1. Validate input using forgotPasswordValidation
    const validation = forgotPasswordValidation(req.body);
    if (validation.error) {
      return res
        .status(400)
        .json({ message: validation.error.details[0].message });
    }

    const { email } = req.body;

    // 2. Check if user exists
    const user = await testingServices.findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    // 3. Generate and store OTP
    const { generateOTP, sendOTPEmail } = await import(
      "../../utils/nodemailer.js"
    );
    const otp = generateOTP();
    await testingServices.storeResetPasswordOTP(user._id, otp);

    // 4. Generate JWT token for password reset
    const jwtToken = jwt.sign(
      { userId: user._id },
      process.env.RESET_PASSWORD_SECRET,
      { expiresIn: process.env.JWT_FORGOT_EXPIRE || "10m" }
    );

    // 5. Send OTP to email with reset link (include token in link)
    await sendOTPEmail(email, otp, user._id, jwtToken);

    // 6. Success response
    return res.status(200).json({
      message: "Password reset link has been sent to your email address.",
      userId: user._id,
      token: jwtToken,
    });
  } catch (error) {
    console.error("Forgot Password Error:", error);
    return res
      .status(500)
      .json({ message: "Something went wrong. Please try again later." });
  }
};

// Verify OTP
const verifyOTP = async (req, res) => {
  try {
    const { userId, otp } = req.body;

    if (!userId || !otp) {
      return res.status(400).json({ message: "User ID and OTP are required" });
    }

    // Verify OTP
    try {
      const user = await testingServices.verifyOTP(userId, otp);
      res.status(200).json({
        message: "OTP verified successfully",
        userId: user._id,
        verified: true,
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: err.message });
  }
};

// Reset Password after OTP verification
const resetPassword = async (req, res) => {
  try {
    const { userId, token, newPassword, confirmPassword } = req.body;
    console.log(req.body, "body");

    // Validate request body
    const { error } = resetPasswordValidation(req.body);
    if (error) {
      return res.status(400).json({ message: error.details[0].message });
    }

    // Verify the token (must match userId and be unexpired)
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.RESET_PASSWORD_SECRET); // Must match secret used during creation
    } catch (err) {
      return res.status(400).json({
        message:
          "Token is invalid or has expired. Please request a new reset link.",
      });
    }

    if (decoded.userId !== userId) {
      return res.status(400).json({
        message: "Invalid token or user ID. Please request a new reset link.",
      });
    }

    // Reset user's password
    const updatedUser = await testingServices.resetPassword(
      userId,
      newPassword
    );

    // Send confirmation email
    const { sendPasswordChangeConfirmationEmail } = await import(
      "../../utils/nodemailer.js"
    );
    await sendPasswordChangeConfirmationEmail(updatedUser?.email);

    res.status(200).json({ message: "Password reset successfully." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Internal server error" });
  }
};

// Verify OTP from Link and Enable Reset Password
const verifyOTPFromLink = async (req, res) => {
  try {
    // Log the received parameters for debugging
    console.log("Query parameters received:", req.query);
    console.log("Body parameters received:", req.body);
    console.log("Request URL:", req.url);
    console.log("Request method:", req.method);
    console.log("Full request:", {
      headers: req.headers,
      query: req.query,
      body: req.body,
      params: req.params,
    });

    // Try to get parameters from either query (GET) or body (POST)
    const userId = req.query.userId || (req.body && req.body.userId);
    const otp = req.query.otp || (req.body && req.body.otp);

    console.log("Extracted parameters:", { userId, otp });

    if (!userId || !otp) {
      console.log("Missing userId or otp in parameters:", {
        userId,
        otp,
      });
      return res.status(400).json({
        message:
          "User ID and OTP are required. Please check your request parameters.",
      });
    }

    // Verify OTP
    try {
      const user = await testingServices.verifyOTP(userId, otp);
      console.log("OTP verified successfully for user:", userId);

      // Redirect to frontend password reset page with verified status
      const redirectUrl = `http://localhost:3000/changepassword?userId=${userId}&verified=true`;
      console.log("Redirecting to:", redirectUrl);
      return res.redirect(redirectUrl);
    } catch (error) {
      console.log("OTP verification failed:", error.message);
      // Redirect with error
      const redirectUrl = `http://localhost:3000/changepassword?error=${encodeURIComponent(error.message)}`;
      return res.redirect(redirectUrl);
    }
  } catch (err) {
    console.log("Server error in verifyOTPFromLink:", err);
    return res.status(500).json({ message: err.message });
  }
};
// Verify user email through link click
const verifyUser = async (req, res) => {
  try {
    // Get parameters from either query (GET) or body (POST)
    const userId = req.query.userId || (req.body && req.body.userId);
    const token = req.query.token || (req.body && req.body.token);

    console.log("Verifying user:", { userId, token });

    if (!userId || !token) {
      return res.status(400).json({
        message: "User ID and verification token are required",
      });
    }

    const user = await testingServices.findUserById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: "User already verified" });
    }

    // Check token match
    if (user.verificationToken !== token) {
      return res.status(400).json({ message: "Invalid verification token" });
    }

    // Check expiry
    // Set token expiry to 5 minutes
    if (new Date() > new Date(user.verificationTokenExpiry)) {
      return res.status(400).json({ message: "Token has expired" });
    } // Mark user as verified
    await testingServices.updateUserById(userId, {
      isVerified: true,
      verificationToken: null,
      verificationTokenExpiry: null,
    });

    // Send verification success email
    const { sendVerificationSuccessEmail } = await import(
      "../../utils/nodemailer.js"
    );
    if (!sendVerificationSuccessEmail) {
      await sendVerificationSuccessEmail(user.email, user.username);
    }
    // Redirect to login page with success message
    const redirectUrl = `http://localhost:3000/login?verified=true`;
    console.log("User verified successfully, redirecting to:", redirectUrl);
    return res.redirect(redirectUrl);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server error" });
  }
};

// Get all users
const getAllUsers = async (req, res) => {
  try {
    const users = await testingServices.getAllUsers();
    res.status(200).json({ users });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Update user status (admin only)
const updateUserStatus = async (req, res) => {
  try {
    const { userId, status } = req.body;

    // Check if the requesting user is an admin
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const requestingUser = await testingServices.findUserById(req.user.id);
    if (!requestingUser || requestingUser.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Unauthorized: Admin access required" });
    }

    // Validate status
    if (!["active", "inactive", "banned"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    // Update the user status
    const updatedUser = await testingServices.updateUserStatus(userId, status);

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Get the io instance from app
    const io = req.app.locals.io;

    if (io) {
      // Emit the status change via socket
      io.emit("statusChanged", { userId, status });

      // If status is 'banned', notify and disconnect the user
      if (status === "banned") {
        // Find socket for the banned user
        const sockets = await io.fetchSockets();
        for (const socket of sockets) {
          const socketUser = socket.data.user;
          if (socketUser && socketUser.id === userId) {
            socket.emit("userBanned", {
              message: "Your account has been banned",
            });
            socket.disconnect(true);
            break;
          }
        }
      }
    }

    res.status(200).json({
      message: `User status updated to ${status}`,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        username: updatedUser.username,
        status: updatedUser.status,
      },
    });
  } catch (error) {
    console.error("Error updating user status:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get all users with their online status
const getUsersWithStatus = async (req, res) => {
  try {
    // Check if the requesting user is authenticated
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const users = await testingServices.getAllUsers();

    // Get the io instance to check which users are connected
    const io = req.app.locals.io;
    const onlineSocketIds = new Set();

    if (io) {
      const sockets = await io.fetchSockets();
      for (const socket of sockets) {
        if (socket.data.user && socket.data.user.id) {
          onlineSocketIds.add(socket.data.user.id);
        }
      }
    }

    // Map users to include their online status
    const mappedUsers = users.map((user) => {
      const userId = user._id.toString();
      return {
        id: userId,
        username: user.username,
        email: user.email,
        status: user.status,
        isOnline: onlineSocketIds.has(userId),
      };
    });

    res.status(200).json({ users: mappedUsers });
  } catch (error) {
    console.error("Error fetching users with status:", error);
    res.status(500).json({ message: error.message });
  }
};

// Remove user (admin only)
const removeUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Check if the requesting user is an admin
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const requestingUser = await testingServices.findUserById(req.user.id);
    if (!requestingUser || requestingUser.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Unauthorized: Admin access required" });
    }

    // Find the user to be removed
    const userToRemove = await testingServices.findUserById(userId);
    if (!userToRemove) {
      return res.status(404).json({ message: "User not found" });
    }

    // Prevent admin from removing themselves
    if (userId === req.user.id) {
      return res.status(400).json({ message: "You cannot remove yourself" });
    }

    // Prevent removing other admins
    if (userToRemove.role === "admin") {
      return res
        .status(400)
        .json({ message: "Cannot remove other administrators" });
    }

    // Get the io instance from app to notify about user removal
    const io = req.app.locals.io;
    if (io) {
      // Find and disconnect the removed user's socket
      const sockets = await io.fetchSockets();
      for (const socket of sockets) {
        const socketUser = socket.data.user;
        if (socketUser && socketUser.id === userId) {
          socket.emit("userRemoved", {
            message: "Your account has been removed by an administrator",
          });
          socket.disconnect(true);
          break;
        }
      } // Emit the removal to all clients
      io.emit("userRemoved", { userId, removedBy: req.user.id });
    }

    // Clean up user data from groups, messages etc. before deleting
    await testingServices.cleanupUserData(userId);

    // Delete the user from the database permanently
    const deletedUser = await testingServices.deleteUser(userId);

    if (!deletedUser) {
      return res
        .status(500)
        .json({ message: "Failed to delete user from database" });
    }

    res.status(200).json({
      message: "User removed and deleted from database successfully",
      user: {
        id: userId,
        email: userToRemove.email,
        username: userToRemove.username,
        status: "deleted",
        deletedBy: req.user.id,
        deletedAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Error removing user:", error);
    res.status(500).json({ message: error.message });
  }
};

// Verify Email function for email verification
const verifyEmail = async (req, res) => {
  try {
    const { userId, token } = req.query;

    if (!userId || !token) {
      return res.status(400).json({
        message: "User ID and verification token are required",
      });
    }

    try {
      // Verify the email using the token
      const user = await testingServices.verifyEmailWithToken(userId, token);

      // If successful, send a verification success email
      const { sendVerificationSuccessEmail } = await import("./email.js");
      await sendVerificationSuccessEmail(user.email, user.username); // Redirect to frontend login page with success message
      const redirectUrl = `http://localhost:3000/login?verified=true`;
      return res.redirect(redirectUrl);
    } catch (error) {
      console.error("Email verification failed:", error.message);
      // Redirect with error
      const redirectUrl = `http://localhost:3000/login?error=${encodeURIComponent(error.message)}`;
      return res.redirect(redirectUrl);
    }
  } catch (err) {
    console.error("Server error in verifyEmail:", err);
    return res
      .status(500)
      .json({ message: "Something went wrong. Please try again later." });
  }
};

// Resend verification email
const resendVerificationEmail = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address is required" });
    }

    // Find user
    const user = await testingServices.findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // If user is already verified
    if (user.isVerified) {
      return res.status(400).json({ message: "Email is already verified" });
    }

    // Generate new verification token
    const { generateVerificationToken, sendVerificationEmail } = await import(
      "./email.js"
    );
    const token = generateVerificationToken();

    // Store the token
    await testingServices.storeVerificationToken(user._id, token);

    // Send verification email
    await sendVerificationEmail(email, user._id, token);

    return res.status(200).json({
      message: "Verification email has been sent. Please check your inbox.",
    });
  } catch (error) {
    console.error("Error resending verification email:", error);
    return res
      .status(500)
      .json({ message: "Failed to resend verification email" });
  }
};

// Ban user (admin only) - Dedicated endpoint for banning users
const banUser = async (req, res) => {
  try {
    // Validate input
    const validation = banUserValidation(req.body);
    if (validation.error) {
      return res
        .status(400)
        .json({ message: validation.error.details[0].message });
    }

    const { userId } = req.body;

    // Check if the requesting user is an admin
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const requestingUser = await testingServices.findUserById(req.user.id);
    if (!requestingUser || requestingUser.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Unauthorized: Admin access required" });
    }

    // Validate userId
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Find the user to be banned
    const userToBan = await testingServices.findUserById(userId);
    if (!userToBan) {
      return res.status(404).json({ message: "User not found" });
    }

    // Prevent admin from banning themselves
    if (userId === req.user.id) {
      return res.status(400).json({ message: "You cannot ban yourself" });
    }

    // Prevent banning other admins
    if (userToBan.role === "admin") {
      return res
        .status(400)
        .json({ message: "Cannot ban other administrators" });
    }

    // Check if user is already banned
    if (userToBan.status === "banned") {
      return res.status(400).json({ message: "User is already banned" });
    }

    // Update user status to banned
    const updatedUser = await testingServices.updateUserStatus(
      userId,
      "banned"
    );

    if (!updatedUser) {
      return res.status(500).json({ message: "Failed to ban user" });
    }

    // Get the io instance from app to notify about user ban
    const io = req.app.locals.io;
    if (io) {
      // Find and disconnect the banned user's socket
      const sockets = await io.fetchSockets();
      for (const socket of sockets) {
        const socketUser = socket.data.user;
        if (socketUser && socketUser.id === userId) {
          socket.emit("userBanned", {
            message: "Your account has been banned by an administrator",
          });
          socket.disconnect(true);
          break;
        }
      }

      // Emit the ban to all clients
      io.emit("userBanned", {
        userId,
        bannedBy: req.user.id,
        bannedAt: new Date(),
        user: {
          id: userId,
          email: userToBan.email,
          username: userToBan.username,
        },
      });
    }

    res.status(200).json({
      message: "User banned successfully",
      user: {
        id: userId,
        email: userToBan.email,
        username: userToBan.username,
        status: "banned",
        bannedBy: req.user.id,
        bannedAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Error banning user:", error);
    res.status(500).json({ message: error.message });
  }
};

// Unban user (admin only) - Dedicated endpoint for unbanning users
const unbanUser = async (req, res) => {
  try {
    // Validate input
    const validation = unbanUserValidation(req.body);
    if (validation.error) {
      return res
        .status(400)
        .json({ message: validation.error.details[0].message });
    }

    const { userId } = req.body;

    // Check if the requesting user is an admin
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const requestingUser = await testingServices.findUserById(req.user.id);
    if (!requestingUser || requestingUser.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Unauthorized: Admin access required" });
    }

    // Validate userId
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Find the user to be unbanned
    const userToUnban = await testingServices.findUserById(userId);
    if (!userToUnban) {
      return res.status(404).json({ message: "User not found" });
    }

    // Check if user is actually banned
    if (userToUnban.status !== "banned") {
      return res.status(400).json({ message: "User is not currently banned" });
    }

    // Update user status to active (unban)
    const updatedUser = await testingServices.updateUserStatus(
      userId,
      "active"
    );

    if (!updatedUser) {
      return res.status(500).json({ message: "Failed to unban user" });
    }

    // Get the io instance from app to notify about user unban
    const io = req.app.locals.io;
    if (io) {
      // Emit the unban to all clients
      io.emit("userUnbanned", {
        userId,
        unbannedBy: req.user.id,
        unbannedAt: new Date(),
        user: {
          id: userId,
          email: userToUnban.email,
          username: userToUnban.username,
        },
      });
    }

    res.status(200).json({
      message: "User unbanned successfully",
      user: {
        id: userId,
        email: userToUnban.email,
        username: userToUnban.username,
        status: "active",
        unbannedBy: req.user.id,
        unbannedAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Error unbanning user:", error);
    res.status(500).json({ message: error.message });
  }
};

// Toggle user role between user and admin
const toggleUserRole = async (req, res) => {
  try {
    const { userId } = req.params;

    // Check if the requesting user is an admin
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Only admins can change user roles.",
      });
    }

    // Prevent admin from changing their own role
    if (req.user.id === userId) {
      return res.status(400).json({
        message: "You cannot change your own role.",
      });
    }

    const updatedUser = await testingServices.toggleUserRole(userId);

    res.status(200).json({
      message: `User role successfully changed to ${updatedUser.role}`,
      data: {
        userId: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        updatedAt: updatedUser.updatedAt,
      },
    });
  } catch (error) {
    console.error("Error toggling user role:", error);
    res.status(500).json({ message: error.message });
  }
};

export default {
  signup,
  login,
  forgotPassword,
  verifyOTP,
  resetPassword,
  verifyOTPFromLink,
  verifyUser,
  getAllUsers,
  updateUserStatus,
  getUsersWithStatus,
  verifyEmail,
  resendVerificationEmail,
  removeUser,
  banUser, // Add the new banUser method
  unbanUser, // Add the new unbanUser method
  toggleUserRole,
};
