import { Router } from "express";
import directMessageController from "../controllers/direct-message-controller.js";
import { authMiddleware } from "../../../middleware/testingAuth.js";

const router = Router();

// Apply auth middleware to all direct message routes
router.use(authMiddleware);

// Direct message routes
router.get("/conversation/:userId", directMessageController.getConversation);
router.get("/contacts", directMessageController.getChatContacts);
router.get("/unread-count", directMessageController.getUnreadCount);
router.post("/send", directMessageController.sendMessage);
router.get("/getmessage", directMessageController.getMessages);

export default router;
