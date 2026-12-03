/**
 * Session settings for Atrium.
 */
import dotenv from "dotenv";
dotenv.config();

import crypto from "crypto";

const ATRIUM_SESSION_SECRET = process.env.ATRIUM_SESSION_SECRET;

if (!ATRIUM_SESSION_SECRET) {
  throw new Error("ATRIUM_SESSION_SECRET is required");
}

export const sessionSecret = ATRIUM_SESSION_SECRET;

export const sessionOptions = {
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  },
};
