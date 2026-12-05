const mongoose = require("mongoose");

const foodSchema = new mongoose.Schema(
    {
        donor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        description: {
            type: String,
            default: ""
        },
        category: {
            type: String,
            enum: [
                "Cooked Food",
                "Fruits",
                "Vegetables",
                "Bakery",
                "Dairy",
                "Packaged Food",
                "Other"
            ],
            required: true
        },
        quantity: {
            type: Number,
            required: true,
            min: 0.01
        },
        unit: {
            type: String,
            enum: ["kg", "grams", "litres", "packets", "servings"],
            default: "kg"
        },
        expiryDate: {
            type: Date,
            required: true
        },
        pickupAddress: {
            type: String,
            required: true
        },
        city: {
            type: String,
            required: true
        },
        imageUrl: {
            type: String,
            default: ""
        },
        status: {
            type: String,
            enum: ["Available", "Partially Reserved", "Reserved", "Completed", "Expired"],
            default: "Available"
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Food", foodSchema);