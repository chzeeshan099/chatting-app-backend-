import jwt from "jsonwebtoken";
import { Test } from "../modules/testing/model.js";

// Simpler auth middleware for testing routes
export const authMiddleware = async (req, res, next) => {
  console.log("Auth middleware triggered");

  try {
    console.log("Headers received:", req.headers);
    const bearer = req?.headers?.authorization;
    console.log("Authorization header value:", bearer);
    if (!bearer) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const token = bearer.split(" ")[1] || "";

    if (!token) {
      return res
        .status(401)
        .json({ message: "Authentication token not found" });
    }

    // Verify the token
    const decoded = jwt.verify(token, "your_jwt_secret", {
      ignoreExpiration: true,
    }); // Using same secret as in login controller

    if (!decoded) {
      return res.status(401).json({ message: "Invalid token" });
    }

    // Find the user
    const user = await Test.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    } // Check if user is banned
    if (user.status === "banned") {
      return res.status(403).json({ message: "Your account has been banned" });
    }

    // Check if user is removed
    if (user.isRemoved) {
      return res.status(403).json({ message: "Your account has been removed" });
    }

    // Attach user to the request object for later use
    req.user = {
      id: user._id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({ message: "Invalid token" });
    }
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired" });
    }
    return res.status(500).json({ message: "Internal server error" });
  }
};
