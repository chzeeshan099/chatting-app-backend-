import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import http from "http"; // For creating HTTP server
import { Server as SocketIO } from "socket.io";
import profanity from "leo-profanity"; // Import leo-profanity for bad language detection
import { OpenAI } from "openai";

import { connect } from "./config/index.js";
import routes from "./routes/index.js";
import { apiError, apiErrorHandler } from "./utils/index.js";
import { compressionMiddleware } from "./middleware/index.js";
import {
  SmsMessage,
  AdminNotification,
  Group,
  GroupMessage,
} from "../src/modules/testing/model.js"; // Import models
import {
  getAllBadWords,
  getWordSeverity,
  detectLanguageCategory,
} from "./config/badWords.js";

// Load environment variables
dotenv.config();

// Debug: Check if environment variables are loaded
console.log("Environment check:");
console.log("OPENAI_API_KEY exists:", !!process.env.OPENAI_API_KEY);
console.log(
  "OPENAI_API_KEY starts with sk-:",
  process.env.OPENAI_API_KEY?.startsWith("sk-")
);

// Initialize profanity filter with default dictionary
profanity.loadDictionary();

// Load comprehensive Asian bad words
const customBadWords = getAllBadWords();
console.log(
  `Loaded ${customBadWords.length} custom bad words for Asian languages`
);
profanity.add(customBadWords);

const app = express();
const port = process.env.PORT || 8080;

// Create HTTP server and attach socket.io
const server = http.createServer(app);
const io = new SocketIO(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"],
  },
});

// Initialize OpenAI Client with error handling
let openai;
try {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY environment variable is not set");
  }

  if (!process.env.OPENAI_API_KEY.startsWith("sk-")) {
    throw new Error(
      "OPENAI_API_KEY does not appear to be a valid OpenAI API key (should start with sk-)"
    );
  }

  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  console.log("OpenAI client initialized successfully");
} catch (error) {
  console.error("Failed to initialize OpenAI client:", error.message);
  console.error(
    "Please check your .env file and ensure OPENAI_API_KEY is set correctly"
  );
  process.exit(1);
}

// Middlewares
app.use(express.json());
app.use(compressionMiddleware());
app.use(cors({ origin: "http://localhost:3000" }));

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "Server is running",
    timestamp: new Date().toISOString(),
  });
});

// Endpoint to detect bad language (Hybrid approach - Local + OpenAI fallback)
app.post("/analyze-text", async (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: "Text is required" });
  }

  try {
    console.log("Analyzing text:", text);

    // First use local profanity detection (fast and free)
    const hasProfanity = profanity.check(text);
    const cleanText = profanity.clean(text);

    let severity = "none";
    let detectionMethod = "local";
    let reason = "";
    let detectedLanguages = [];
    let badWordsFound = [];

    if (hasProfanity) {
      // Find actual bad words in the text
      const words = text.toLowerCase().split(/[\s\W]+/);
      badWordsFound = words.filter((word) => profanity.check(word));

      // Determine severity based on worst word found
      let maxSeverity = "low";
      badWordsFound.forEach((word) => {
        const wordSeverity = getWordSeverity(word);
        if (wordSeverity === "high") maxSeverity = "high";
        else if (wordSeverity === "medium" && maxSeverity !== "high")
          maxSeverity = "medium";
      });

      severity = maxSeverity;
      detectedLanguages = detectLanguageCategory(text);

      reason =
        `Contains ${badWordsFound.length} inappropriate word(s): [${badWordsFound.join(", ")}]. ` +
        `Languages detected: ${detectedLanguages.length > 0 ? detectedLanguages.join(", ") : "general"}. ` +
        `Severity: ${severity}.`;
    } else {
      reason =
        "Text appears clean according to comprehensive profanity filter covering multiple Asian languages.";
    }

    // If local detection finds issues, return immediately with detailed info
    if (hasProfanity) {
      const analysis = {
        hasBadLanguage: true,
        severity: severity,
        reason: reason,
        badWordsFound: badWordsFound,
        detectedLanguages: detectedLanguages,
        cleanedText: cleanText,
        detectionMethod: "comprehensive-local-filter",
        totalBadWords: badWordsFound.length,
      };

      return res.json({
        text: text,
        analysis: analysis,
        timestamp: new Date().toISOString(),
      });
    }

    // If local detection is clean, try OpenAI for more sophisticated analysis (if available)
    try {
      if (openai) {
        console.log(
          "Local detection clean, trying OpenAI for advanced analysis..."
        );

        const response = await openai.chat.completions.create({
          model: "gpt-3.5-turbo",
          messages: [
            {
              role: "system",
              content:
                'You are a content moderator. Analyze text for inappropriate content including profanity, hate speech, threats, or offensive language. Respond with a JSON object containing: {"hasBadLanguage": true/false, "severity": "low/medium/high", "reason": "explanation"}',
            },
            {
              role: "user",
              content: `Analyze this text for bad language: "${text}"`,
            },
          ],
          max_tokens: 150,
          temperature: 0.3,
        });

        const result = response.choices[0].message.content.trim();
        let analysis = JSON.parse(result);
        analysis.detectionMethod = "openai-enhanced";

        return res.json({
          text: text,
          analysis: analysis,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (openaiError) {
      console.log(
        "OpenAI failed (quota/billing issue), using local detection result:",
        openaiError.message
      );
    }

    // Fallback to local result if OpenAI fails
    const analysis = {
      hasBadLanguage: false,
      severity: "none",
      reason: reason,
      badWordsFound: [],
      detectedLanguages: [],
      detectionMethod: "comprehensive-local-filter",
      totalBadWords: 0,
      supportedLanguages: [
        "urdu",
        "hindi",
        "punjabi",
        "bengali",
        "tamil",
        "telugu",
        "gujarati",
        "malayalam",
        "marathi",
      ],
    };

    res.json({
      text: text,
      analysis: analysis,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Detailed error:", error);

    res.status(500).json({
      error: "Error processing the text",
      details: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Simple bad language detection without OpenAI (fallback)
app.post("/analyze-text-simple", async (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: "Text is required" });
  }

  try {
    // Use leo-profanity for basic detection
    const hasProfanity = profanity.check(text);
    const cleanText = profanity.clean(text);

    let severity = "low";
    if (hasProfanity) {
      // Count bad words to determine severity
      const badWordCount = text
        .split(" ")
        .filter((word) => profanity.check(word)).length;
      if (badWordCount > 2) severity = "high";
      else if (badWordCount > 1) severity = "medium";
    }

    const analysis = {
      hasBadLanguage: hasProfanity,
      severity: hasProfanity ? severity : "none",
      reason: hasProfanity
        ? "Contains profanity or inappropriate language"
        : "Text appears clean",
      cleanedText: cleanText,
    };

    res.json({
      text: text,
      analysis: analysis,
      method: "leo-profanity",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error in simple analysis:", error);
    res.status(500).json({
      error: "Error processing the text with simple method",
      details: error.message,
    });
  }
});

// Test endpoint to check all detection methods
app.get("/test-detection", async (req, res) => {
  const testTexts = [
    "Hello, how are you today?",
    "This is damn good!",
    "You are such an idiot",
    "gandu saala mc bc",
    "I love you so much!",
    "What a beautiful day!",
  ];

  const results = [];

  for (const text of testTexts) {
    const hasProfanity = profanity.check(text);
    const cleanText = profanity.clean(text);

    results.push({
      originalText: text,
      hasBadLanguage: hasProfanity,
      cleanedText: cleanText,
      method: "leo-profanity",
    });
  }

  res.json({
    message: "Bad language detection test results",
    results: results,
    customWordsDetected: customBadWords.filter((word) =>
      testTexts.some((text) => text.toLowerCase().includes(word))
    ),
    timestamp: new Date().toISOString(),
  });
});

// Routes
routes(app);

// Error Handling
app.use((req, res, next) => next(new apiError(404, "Not found", "server")));
app.use(apiErrorHandler);

// Track online users
const onlineUsers = new Map(); // userId -> { username, socketId, status }

// Import user services to update status in database
import testingServices from "./modules/testing/services.js";

// Socket.IO logic
io.on("connection", (socket) => {
  console.log("New user connected");

  // Listen for user info on connect
  socket.on("userOnline", async ({ userId, username }) => {
    if (userId) {
      try {
        // Get user from database to check if they're banned
        const user = await testingServices.findUserById(userId);

        if (!user) {
          socket.emit("error", { message: "User not found" });
          return;
        }

        // If user is banned, reject connection
        if (user.status === "banned") {
          socket.emit("userBanned", {
            message: "Your account has been banned",
          });
          return;
        }

        // Update user status in database to active
        await testingServices.updateUserStatus(userId, "active");

        // Store user in memory map
        onlineUsers.set(userId, {
          username,
          socketId: socket.id,
          status: "active",
        });

        // Emit updated online users list with status
        const onlineUsersList = await getOnlineUsersList();
        io.emit("onlineUsers", onlineUsersList);
      } catch (error) {
        console.error("Error handling user online status:", error);
        socket.emit("error", { message: "Error updating user status" });
      }
    }
  });
  socket.on("getMessages", async () => {
    const messages = await SmsMessage.find().sort({ time: 1 });
    // Include recipient information in filtered messages
    const filtered = messages.map((m) => ({
      userId: m.userId,
      username: m.username,
      text: m.text,
      recipientId: m.recipientId,
      recipient: m.recipient,
      time: m.time,
    }));
    socket.emit("previousMessages", filtered);
  });

  // Endpoint to get user statuses
  socket.on("getUserStatuses", async () => {
    try {
      const usersList = await getOnlineUsersList();
      socket.emit("userStatuses", usersList);
    } catch (error) {
      console.error("Error getting user statuses:", error);
      socket.emit("error", { message: "Error fetching user statuses" });
    }
  });
  socket.on("chatMessage", async (msg) => {
    // Validate and get proper user information
    let username = msg.username;
    let userId = msg.userId;
    let recipient = msg.recipient;
    let recipientId = msg.recipientId;

    // If we don't have username, try to fetch from database
    if (!username && userId) {
      try {
        const user = await Test.findById(userId);
        if (user) {
          username = user.username || user.name;
        }
      } catch (error) {
        console.log("Error fetching sender user:", error);
      }
    }

    // If we don't have recipient name, try to fetch from database
    if (!recipient && recipientId && recipientId !== "all") {
      try {
        const recipientUser = await Test.findById(recipientId);
        if (recipientUser) {
          recipient = recipientUser.username || recipientUser.name;
        }
      } catch (error) {
        console.log("Error fetching recipient user:", error);
      }
    }

    // Fallback names if still undefined
    username = username || "Unknown User";
    recipient = recipient || "Unknown Recipient";

    // Bad words detection using leo-profanity
    const hasProfanity = profanity.check(msg.text);
    const isMessageClean = !hasProfanity;

    if (!isMessageClean) {
      // Notify admin (emit to all admins or a specific admin socket)
      io.emit("adminNotification", {
        message: `User '${username}' sent a message with bad language: '${msg.text}' to recipient '${recipient || "everyone"}'`,
        userId: userId,
        username: username,
        text: msg.text,
        recipientId: recipientId || "all",
        recipientName: recipient || "everyone",
        time: new Date(),
        type: "abuse",
      });

      // Save admin notification to database
      const notification = new AdminNotification({
        message: `User '${username}' sent a message with bad language: '${msg.text}' to recipient '${recipient || "everyone"}'`,
        userId: userId,
        username: username,
        text: msg.text,
        recipientId: recipientId || "all",
        recipientName: recipient || "everyone",
        time: new Date(),
        type: "abuse",
      });
      await notification.save();
      // Optionally, do not save or broadcast the message
    } else {
      // msg should contain userId, username, text, time
      const newMsg = new SmsMessage({
        userId: userId,
        username: username,
        text: msg.text,
        recipientId: recipientId,
        recipient: recipient,
        time: msg.time || new Date(),
      });
      await newMsg.save(); // Create notification for direct chat message (for admin monitoring)
      const chatNotification = new AdminNotification({
        message: `User '${username}' sent a direct message to '${recipient || "unknown"}': '${msg.text}'`,
        userId: userId,
        username: username,
        text: msg.text,
        recipientId: recipientId || "all",
        recipientName: recipient || "everyone",
        time: new Date(),
        type: "general",
      });
      await chatNotification.save(); // Emit real-time notification to admins
      io.emit("adminNotification", {
        message: `User '${username}' sent a direct message to '${recipient || "unknown"}': '${msg.text}'`,
        userId: userId,
        username: username,
        text: msg.text,
        recipientId: recipientId || "all",
        recipientName: recipient || "everyone",
        time: new Date(),
        type: "general",
      });

      // Only broadcast the required fields
      io.emit("chatMessage", {
        userId: newMsg.userId,
        username: username,
        text: msg.text,
        recipientId: recipientId,
        recipient: recipient,
        time: newMsg.time,
      });
    }
  });
  socket.on("disconnect", async () => {
    // Find user in onlineUsers map
    let disconnectedUserId = null;
    for (const [userId, info] of onlineUsers.entries()) {
      if (info.socketId === socket.id) {
        disconnectedUserId = userId;
        onlineUsers.delete(userId);
        break;
      }
    }

    // Update user status in database to inactive
    if (disconnectedUserId) {
      try {
        await testingServices.updateUserStatus(disconnectedUserId, "inactive");

        // Emit updated online users list
        const onlineUsersList = await getOnlineUsersList();
        io.emit("onlineUsers", onlineUsersList);
      } catch (error) {
        console.error("Error updating user status on disconnect:", error);
      }
    }
    console.log("User disconnected");
  });

  // Handle admin banning a user
  socket.on("banUser", async ({ adminId, userId }) => {
    try {
      // Check if the sender is an admin
      const admin = await testingServices.findUserById(adminId);
      if (!admin || admin.role !== "admin") {
        socket.emit("error", { message: "Unauthorized action" });
        return;
      }

      // Ban the user in the database
      await testingServices.updateUserStatus(userId, "banned");

      // Find the banned user's socket and disconnect them
      const bannedUserInfo = onlineUsers.get(userId);
      if (bannedUserInfo) {
        const bannedSocket = io.sockets.sockets.get(bannedUserInfo.socketId);
        if (bannedSocket) {
          bannedSocket.emit("userBanned", {
            message: "Your account has been banned",
          });
          bannedSocket.disconnect(true);
        }
        onlineUsers.delete(userId);
      }

      // Emit updated online users list
      const onlineUsersList = await getOnlineUsersList();
      io.emit("onlineUsers", onlineUsersList);

      // Confirm to admin
      socket.emit("userBanned", { userId, success: true });
    } catch (error) {
      console.error("Error banning user:", error);
      socket.emit("error", { message: "Error banning user" });
    }
  });

  // Group chat message handling
  socket.on("joinGroup", async ({ userId, groupId }) => {
    try {
      // Check if user exists and is a member of the group
      const group = await Group.findById(groupId);
      if (!group) {
        socket.emit("error", { message: "Group not found" });
        return;
      }

      const isMember = group.members.some(
        (m) => m.userId.toString() === userId.toString()
      );

      if (!isMember) {
        socket.emit("error", { message: "You are not a member of this group" });
        return;
      }

      // Add socket to a group-specific room
      socket.join(`group-${groupId}`);
      socket.emit("joinedGroup", { groupId, name: group.name });
    } catch (error) {
      console.error("Error joining group:", error);
      socket.emit("error", { message: "Error joining group" });
    }
  });

  socket.on("leaveGroup", ({ groupId }) => {
    socket.leave(`group-${groupId}`);
    socket.emit("leftGroup", { groupId });
  });
  socket.on("groupMessage", async (msg) => {
    try {
      // Validate and get proper user and group information
      let senderName = msg.senderName || msg.username;
      let groupName = msg.groupName;
      let senderId = msg.senderId || msg.userId;
      let groupId = msg.groupId;

      // If we don't have sender name, try to fetch from database
      if (!senderName && senderId) {
        try {
          const user = await Test.findById(senderId);
          if (user) {
            senderName = user.username || user.name;
          }
        } catch (error) {
          console.log("Error fetching user:", error);
        }
      }

      // If we don't have group name, try to fetch from database
      if (!groupName && groupId) {
        try {
          const group = await Group.findById(groupId);
          if (group) {
            groupName = group.name;
          }
        } catch (error) {
          console.log("Error fetching group:", error);
        }
      }

      // Fallback names if still undefined
      senderName = senderName || "Unknown User";
      groupName = groupName || "Unknown Group";

      // Check for profanity
      const hasProfanity = profanity.check(msg.text);
      const isMessageClean = !hasProfanity;

      // If message has profanity, notify admins but don't save or broadcast
      if (!isMessageClean) {
        // Notify admins of group abuse
        io.emit("adminNotification", {
          message: `User '${senderName}' sent a message with bad language in group '${groupName}': '${msg.text}'`,
          userId: senderId,
          username: senderName,
          text: msg.text,
          groupId: groupId,
          groupName: groupName,
          time: new Date(),
          type: "abuse",
        }); // Save admin notification
        const notification = new AdminNotification({
          message: `User '${senderName}' sent a message with bad language in group '${groupName}': '${msg.text}'`,
          userId: senderId,
          username: senderName,
          text: msg.text,
          recipientId: groupId,
          recipientName: groupName,
          groupId: groupId,
          groupName: groupName,
          time: new Date(),
          type: "abuse",
        });
        await notification.save();

        // Notify sender that message contained prohibited content
        socket.emit("messageRejected", {
          message: "Your message contains prohibited language and was not sent",
          time: new Date(),
        });
      } else {
        // Create and save the message
        const newMsg = new GroupMessage({
          groupId: groupId,
          senderId: senderId,
          senderName: senderName,
          text: msg.text,
          readBy: [{ userId: senderId }], // Sender has already read it
        });

        await newMsg.save(); // Create notification for group message (for admin monitoring)
        const groupNotification = new AdminNotification({
          message: `User '${senderName}' sent a message in group '${groupName}': '${msg.text}'`,
          userId: senderId,
          username: senderName,
          text: msg.text,
          recipientId: groupId,
          recipientName: groupName,
          groupId: groupId,
          groupName: groupName,
          time: new Date(),
          type: "general",
        });
        await groupNotification.save();

        // Emit real-time notification to admins
        io.emit("adminNotification", {
          message: `User '${senderName}' sent a message in group '${groupName}': '${msg.text}'`,
          userId: senderId,
          username: senderName,
          text: msg.text,
          groupId: groupId,
          groupName: groupName,
          time: new Date(),
          type: "general",
        });
        await newMsg.save();

        // Broadcast to the specific group room
        io.to(`group-${msg.groupId}`).emit("groupMessage", {
          id: newMsg._id,
          groupId: newMsg.groupId,
          senderId: newMsg.senderId,
          senderName: newMsg.senderName,
          text: newMsg.text,
          time: newMsg.createdAt,
        });
      }
    } catch (error) {
      console.error("Error handling group message:", error);
      socket.emit("error", { message: "Error sending group message" });
    }
  });
});

// Helper function to get online users list with status
async function getOnlineUsersList() {
  try {
    // Get all users from database to include their status
    const allUsers = await testingServices.getAllUsers();

    // Map to the format needed for the client
    return allUsers.map((user) => ({
      userId: user._id.toString(),
      username: user.username,
      status: user.status,
      isOnline: onlineUsers.has(user._id.toString()),
    }));
  } catch (error) {
    console.error("Error getting online users list:", error);
    return [];
  }
}

// Connect to DB and start server
async function connectServer() {
  try {
    connect(); // Connect to your DB
    server.listen(port, () => {
      console.log(`Server is running on port ${port}`);
    });
  } catch (err) {
    console.error("Error starting server:", err?.message);
  }
}

connectServer();
