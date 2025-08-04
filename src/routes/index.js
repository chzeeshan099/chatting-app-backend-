import express from "express";
import users from "../modules/users/router.js";
import roles from "../modules/users/roles-permissions/router.js";
import testingRoutes from "../modules/testing/routes.js";
import notificationRoutes from "../modules/testing/routes/notification.js"; // Import notification routes

export default (app) => {
  const apiV1Router = express.Router();
  apiV1Router.use("/users", users);
  apiV1Router.use("/users", roles);
  apiV1Router.use("/testing", testingRoutes);
  apiV1Router.use("/notifications", notificationRoutes); // Add notification routes
  app.use("/api/v1", apiV1Router);
  app.get("/", (req, res) => {
    return res.status(200).json({ message: "Server up and running!" });
  });
};
