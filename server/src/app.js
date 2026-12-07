const express = require("express");
const cors = require("cors");
const { clientOrigin } = require("./config");
const authRoutes = require("./routes/auth");
const createReadingsRouter = require("./routes/readings");
const createReportsRouter = require("./routes/reports");
const requireAuth = require("./middleware/auth");

const app = express();

app.use(cors({ origin: clientOrigin }));
app.use(express.json());
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/readings", requireAuth, createReadingsRouter());
app.use("/api/reports", requireAuth, createReportsRouter());
app.use((error, _req, res, _next) => {
  console.error(error);
  return res.status(500).json({ error: "Something went wrong. Please try again." });
});

module.exports = app;
