const express = require("express");
const Food = require("../models/Food");
const FoodRequest = require("../models/FoodRequest");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// CREATE FOOD REQUEST
router.post(
    "/",
    protect,
    authorize("recipient", "ngo"),
    async (req, res) => {
        try {
            const { foodId, quantity, message } = req.body;

            const food = await Food.findById(foodId);

            if (!food) {
                return res.status(404).json({
                    message: "Food listing not found"
                });
            }

            if (
                food.expiryDate <= new Date() ||
                !["Available", "Partially Reserved"].includes(food.status)
            ) {
                return res.status(400).json({
                    message: "This food is no longer available"
                });
            }

            if (food.donor.toString() === req.user._id.toString()) {
                return res.status(400).json({
                    message: "You cannot request your own donation"
                });
            }

            if (
                !Number.isFinite(Number(quantity)) ||
                Number(quantity) <= 0 ||
                Number(quantity) > food.quantity
            ) {
                return res.status(400).json({
                    message: "Requested quantity is invalid"
                });
            }

            const existing = await FoodRequest.findOne({
                food: foodId,
                requester: req.user._id,
                status: { $in: ["Pending", "Approved"] }
            });

            if (existing) {
                return res.status(409).json({
                    message: "You already have an active request for this food"
                });
            }

            const request = await FoodRequest.create({
                food: foodId,
                requester: req.user._id,
                quantity: Number(quantity),
                message
            });

            res.status(201).json({
                message: "Food request submitted",
                request
            });
        } catch (error) {
            res.status(500).json({ message: error.message });
        }
    }
);

// MY REQUESTS
router.get("/my-requests", protect, async (req, res) => {
    try {
        const requests = await FoodRequest.find({
            requester: req.user._id
        })
            .populate("food")
            .sort({ createdAt: -1 });

        res.json(requests);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// REQUESTS FOR DONOR'S LISTINGS
router.get("/received", protect, async (req, res) => {
    try {
        const listings = await Food.find({
            donor: req.user._id
        }).select("_id");

        const requests = await FoodRequest.find({
            food: { $in: listings.map((item) => item._id) }
        })
            .populate("food")
            .populate("requester", "name email phone city")
            .sort({ createdAt: -1 });

        res.json(requests);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// APPROVE OR REJECT REQUEST
router.patch("/:id/status", protect, async (req, res) => {
    try {
        const { status } = req.body;

        if (!["Approved", "Rejected", "Collected"].includes(status)) {
            return res.status(400).json({
                message: "Invalid request status"
            });
        }

        const request = await FoodRequest.findById(req.params.id)
            .populate("food");

        if (!request) {
            return res.status(404).json({
                message: "Request not found"
            });
        }

        if (
            request.food.donor.toString() !== req.user._id.toString() &&
            req.user.role !== "admin"
        ) {
            return res.status(403).json({
                message: "Not authorized to update this request"
            });
        }

        if (request.status !== "Pending" && status !== "Collected") {
            return res.status(400).json({
                message: "This request has already been processed"
            });
        }

        if (status === "Approved") {
            const food = await Food.findOneAndUpdate(
                {
                    _id: request.food._id,
                    status: { $in: ["Available", "Partially Reserved"] },
                    quantity: { $gte: request.quantity },
                    expiryDate: { $gt: new Date() }
                },
                [
                    {
                        $set: {
                            quantity: {
                                $subtract: ["$quantity", request.quantity]
                            }
                        }
                    }
                ],
                { new: true }
            );

            if (!food) {
                return res.status(409).json({
                    message: "Not enough food quantity remains"
                });
            }

            food.status =
                food.quantity === 0 ? "Reserved" : "Partially Reserved";

            await food.save();
        }

        request.status = status;
        await request.save();

        res.json({
            message: `Request ${status.toLowerCase()} successfully`,
            request
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;