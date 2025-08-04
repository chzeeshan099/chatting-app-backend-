import { Router } from "express";
import groupController from "../controllers/group-controller.js";
import { authMiddleware } from "../../../middleware/testingAuth.js";

const router = Router();

// Apply auth middleware to all group routes
router.use(authMiddleware);

// Group routes
router.post("/create", groupController.createGroup);
router.get("/user-groups", groupController.getUserGroups);
router.get("/:groupId", groupController.getGroupById);
router.post("/add-member", groupController.addGroupMember);
router.post("/remove-member", groupController.removeGroupMember);
router.post("/update-role", groupController.updateMemberRole);
router.post("/rename", groupController.renameGroup);
router.post("/leave", groupController.leaveGroup);
router.delete("/delete", groupController.deleteGroup);
router.get("/:groupId/messages", groupController.getGroupMessages);
router.post("/send-message", groupController.sendGroupMessage);
router.post("/transfer-ownership", groupController.transferOwnership);

export default router;
