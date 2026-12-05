require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const app = express();

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000"
}));

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// API ROUTES
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/food", require("./routes/foodRoutes"));
app.use("/api/requests", require("./routes/requestRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));

// HEALTH CHECK
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to FoodShare AI API",
        status: "Running"
    });
});

// NOT FOUND
app.use((req, res) => {
    res.status(404).json({
        message: "API endpoint not found"
    });
});

// ERROR HANDLER
app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({
        message: "Internal server error"
    });
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`FoodShare AI server running on port ${PORT}`);
    });
});