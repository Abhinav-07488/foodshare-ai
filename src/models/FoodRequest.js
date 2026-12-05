const mongoose = require("mongoose");

const foodRequestSchema = new mongoose.Schema(
    {
        food: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Food",
            required: true
        },
        requester: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        quantity: {
            type: Number,
            required: true,
            min: 0.01
        },
        message: {
            type: String,
            default: ""
        },
        status: {
            type: String,
            enum: ["Pending", "Approved", "Rejected", "Collected"],
            default: "Pending"
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("FoodRequest", foodRequestSchema);