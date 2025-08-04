import mongoose from "mongoose";
const { Schema } = mongoose;

// Direct Message schema for one-on-one conversations
const directMessageSchema = new Schema(
  {
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "Test",
      required: true,
    },
    senderName: {
      type: String,
      required: true,
    },
    receiverId: {
      type: Schema.Types.ObjectId,
      ref: "Test",
      required: true,
    },
    receiverName: {
      type: String,
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["sent", "delivered", "read"],
      default: "sent",
    },
  },
  {
    timestamps: true,
  }
);

const DirectMessage = mongoose.model("DirectMessage", directMessageSchema);

export default DirectMessage;
