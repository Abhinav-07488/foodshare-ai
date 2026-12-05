const express = require("express");
const Food = require("../models/Food");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// GET ALL AVAILABLE FOOD
router.get("/", async (req, res) => {
    try {
        const { city, category, search } = req.query;

        const filter = {
            status: { $in: ["Available", "Partially Reserved"] },
            expiryDate: { $gt: new Date() }
        };

        if (city) {
            filter.city = new RegExp(`^${city}$`, "i");
        }

        if (category) {
            filter.category = category;
        }

        if (search) {
            filter.title = { $regex: search, $options: "i" };
        }

        const foods = await Food.find(filter)
            .populate("donor", "name city")
            .sort({ createdAt: -1 });

        res.json(foods);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET DONOR'S FOOD
router.get("/my-listings", protect, async (req, res) => {
    try {
        const foods = await Food.find({
            donor: req.user._id
        }).sort({ createdAt: -1 });

        res.json(foods);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ADD FOOD DONATION
router.post(
    "/",
    protect,
    authorize("donor", "ngo"),
    async (req, res) => {
        try {
            const {
                title,
                description,
                category,
                quantity,
                unit,
                expiryDate,
                pickupAddress,
                city,
                imageUrl
            } = req.body;

            if (
                !title ||
                !category ||
                !quantity ||
                !expiryDate ||
                !pickupAddress ||
                !city
            ) {
                return res.status(400).json({
                    message: "Please provide all required food details"
                });
            }

            if (new Date(expiryDate) <= new Date()) {
                return res.status(400).json({
                    message: "Expiry date must be in the future"
                });
            }

            const food = await Food.create({
                donor: req.user._id,
                title,
                description,
                category,
                quantity,
                unit,
                expiryDate,
                pickupAddress,
                city,
                imageUrl
            });

            res.status(201).json({
                message: "Food donation published successfully",
                food
            });
        } catch (error) {
            res.status(500).json({ message: error.message });
        }
    }
);

// UPDATE FOOD LISTING
router.put("/:id", protect, async (req, res) => {
    try {
        const food = await Food.findById(req.params.id);

        if (!food) {
            return res.status(404).json({
                message: "Food listing not found"
            });
        }

        if (
            food.donor.toString() !== req.user._id.toString() &&
            req.user.role !== "admin"
        ) {
            return res.status(403).json({
                message: "You cannot update this listing"
            });
        }

        const allowedFields = [
            "title",
            "description",
            "category",
            "quantity",
            "unit",
            "expiryDate",
            "pickupAddress",
            "city",
            "imageUrl"
        ];

        allowedFields.forEach((field) => {
            if (req.body[field] !== undefined) {
                food[field] = req.body[field];
            }
        });

        await food.save();

        res.json({
            message: "Food listing updated",
            food
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE FOOD LISTING
router.delete("/:id", protect, async (req, res) => {
    try {
        const food = await Food.findById(req.params.id);

        if (!food) {
            return res.status(404).json({
                message: "Food listing not found"
            });
        }

        if (
            food.donor.toString() !== req.user._id.toString() &&
            req.user.role !== "admin"
        ) {
            return res.status(403).json({
                message: "You cannot delete this listing"
            });
        }

        await food.deleteOne();

        res.json({ message: "Food listing deleted" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;