import express from "express";

import { profileJson, staffAccountsJson } from "../handlers/api.js";
import {
  requireAuth,
  requireAdmin,
} from "../middleware/auth.js"; /** imported requireAdmin module */

export const apiRoutes = express.Router();

apiRoutes.get("/api/profile/:id", requireAuth, profileJson);
apiRoutes.get(
  "/api/admin/users",
  requireAuth,
  requireAdmin,
  staffAccountsJson,
); /** added requireAdmin module */
