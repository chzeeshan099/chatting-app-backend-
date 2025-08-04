import { Router } from "express";
import controller from "./controller.js";
import groupRoutes from "./routes/group-routes.js";
import directMessageRoutes from "./routes/direct-message-routes.js";
import directMessageController from "./controllers/direct-message-controller.js";
import { authMiddleware } from "../../middleware/testingAuth.js";

const router = Router();
router.post("/signup", controller.signup);
router.post("/login", controller.login);
router.post("/forget-password", controller.forgotPassword);
router.post("/verify-otp", controller.verifyOTP);
router.post("/reset-password", controller.resetPassword);
router.post("/verify-otp-link", controller.verifyOTPFromLink); // Route for handling form submissions (POST)
// router.post("/verify-user", controller.verifyUser); // Route for handling form submissions (POST)
router.get("/verify-user", controller.verifyUser); // Route for handling verification link clicks (GET)
router.get("/all-users", controller.getAllUsers);
router.get("/verify-email", controller.verifyEmail); // New route for email verification
router.post("/resend-verification", controller.resendVerificationEmail); // New route to resend verification email
router.post("/update-user-status", authMiddleware, controller.updateUserStatus);
router.get("/users-status", authMiddleware, controller.getUsersWithStatus);
router.delete("/remove-user/:userId", authMiddleware, controller.removeUser); // Route to remove/disable user
router.post("/ban-user", authMiddleware, controller.banUser); // Route to ban user
router.post("/unban-user", authMiddleware, controller.unbanUser); // Route to unban user
router.patch(
  "/update-user-role/:userId",
  authMiddleware,
  controller.toggleUserRole
); // Route to toggle user role between user and admin
router.use("/groups", groupRoutes);
router.use("/messages", directMessageRoutes);
router.get(
  "/conversation/:userId",
  authMiddleware,
  directMessageController.getConversation
);

export default router;
