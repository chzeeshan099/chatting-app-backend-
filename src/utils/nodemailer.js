import nodemailer from "nodemailer";
import { config } from "../config/index.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
// ✅ Create Gmail transporter using app password
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: config.email.address, // Your Gmail address
    pass: config.email.password, // Your Gmail App Password
  },
});

// ✅ Verify connection
transporter.verify((error, success) => {
  if (error) {
    console.error("SMTP connection failed:", error.message);
  } else {
    console.log("SMTP server is ready to send emails.");
  }
});

// ✅ Generate OTP
export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit
};

// ✅ Send OTP Email with Reset Link
// Accepts an extra token param for custom reset token
export const sendOTPEmail = async (email, otp, userId, resetToken) => {
  try {
    // Use provided resetToken if available, otherwise generate one (for backward compatibility)
    let token = resetToken;
    if (!token) {
      token = jwt.sign(
        { userId, purpose: "password-reset" },
        process.env.RESET_PASSWORD_SECRET,
        { expiresIn: process.env.JWT_FORGOT_EXPIRE || "10m" }
      );
    }

    // ✅ Create reset link using the token
    const verifyLink = `http://localhost:3000/changepassword?token=${token}`;
    console.log("Generated verification link:", verifyLink);

    const mailOptions = {
      from: `"Your App Team" <${config.email.address}>`,
      to: email,
      subject: "Password Reset OTP",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 5px;">
          <h2 style="color: #333; text-align: center;">Password Reset OTP</h2>
          <p>Hello,</p>
          <p>Here is your OTP to reset your password:</p>
          <p>This OTP is valid for 10 minutes. If you didn't request it, please ignore this email.</p>
          <p>You can also click the button below to verify your OTP and reset your password:</p>
          <div style="text-align: center; margin: 25px 0;">
            <a href="${verifyLink}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Reset Password</a>
          </div>
          <p>Or copy and paste this link into your browser:</p>
          <p style="background-color: #f0f0f0; padding: 10px; word-break: break-all;">${verifyLink}</p>
          <p>Thanks,<br>Your App Team</p>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("OTP email sent:", info.response);
    return info;
  } catch (error) {
    console.error("Error sending OTP email:", error.message);
    throw new Error("Failed to send OTP email");
  }
};

// ✅ Send Password Change Confirmation Email
export const sendPasswordChangeConfirmationEmail = async (email) => {
  try {
    const mailOptions = {
      from: `"Your App Team" <${config.email.address}>`,
      to: email,
      subject: "Password Changed Successfully",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 5px;">
          <h2 style="color: #333; text-align: center;">Password Changed Successfully</h2>
          <p>Hello,</p>
          <p>Your password has been changed successfully.</p>
          <p>If you did not make this change, please contact support immediately.</p>
          <p>Thanks,<br>Your App Team</p>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("Password confirmation email sent:", info.response);
    return info;
  } catch (error) {
    console.error("Error sending confirmation email:", error.message);
    throw new Error(error.message);
  }
};


// Create transporter using app password
// const transporter = nodemailer.createTransport({
//   service: "gmail",
//   auth: {
//     user: config.email.address,
//     pass: config.email.password,
//   },
// });

// Verify connection
transporter.verify((error, success) => {
  if (error) {
    console.error("SMTP connection failed:", error.message);
  } else {
    console.log("SMTP server is ready to send verification emails.");
  }
});

// Generate verification token
export const generateVerificationToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

// Send verification email
export const sendVerificationEmail = async (email, userId, token) => {
  try {
    // Create verification link pointing to the backend verification endpoint
    const backendUrl = "http://localhost:3000/"; // Use hardcoded URL for consistency
    // Build the verification link with the proper API path
    const verifyLink = `${backendUrl}/verifyemail?token=${token}&userId=${userId}`;
  

    const mailOptions = {
      from: `"Your App Team" <${config.email.address}>`,
      to: email,
      subject: "Please Verify Your Email Address",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 5px;">
          <h2 style="color: #333; text-align: center;">Email Verification</h2>
          <p>Hello,</p>
          <p>Thank you for signing up! To complete your registration, please verify your email address by clicking the button below:</p>
          <div style="text-align: center; margin: 25px 0;">
            <a href="${verifyLink}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Verify Email</a>
          </div>
          <p>Or copy and paste this link into your browser:</p>
          <p style="background-color: #f0f0f0; padding: 10px; word-break: break-all;">${verifyLink}</p>
          <p>This verification link will expire in 1 hour.</p>
          <p>Thanks,<br>Your App Team</p>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("Verification email sent:", info.response);
    return info;
  } catch (error) {
    console.error("Error sending verification email:", error.message);
    throw new Error("Failed to send verification email");
  }
};

// Send verification success confirmation email
export const sendVerificationSuccessEmail = async (email, username) => {
  try {
    // Get the frontend URL from config or use a default
    const frontendUrl = config.frontEndUrl || "http://localhost:3000/";
    const loginLink = `${frontendUrl}${frontendUrl.endsWith("/") ? "" : "/"}login`;

    const mailOptions = {
      from: `"Your App Team" <${config.email.address}>`,
      to: email,
      subject: "Email Successfully Verified",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 5px;">
          <h2 style="color: #333; text-align: center;">Email Verified Successfully!</h2>
          <p>Hello ${username || ""},</p>
          <p>Your email has been successfully verified. You can now login to your account.</p>
          <div style="text-align: center; margin: 25px 0;">
            <a href="${loginLink}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Login to Your Account</a>
          </div>
          <p>Thanks,<br>Your App Team</p>
        </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("Verification success email sent:", info.response);
    return info;
  } catch (error) {
    console.error("Error sending verification success email:", error.message);
    throw new Error("Failed to send verification success email");
  }
};
