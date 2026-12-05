const express = require("express");
const Food = require("../models/Food");
const FoodRequest = require("../models/FoodRequest");
const { protect } = require("../middleware/auth");

const router = express.Router();

router.get("/dashboard", protect, async (req, res) => {
    try {
        const isAdmin = req.user.role === "admin";

        const foodFilter = isAdmin ? {} : { donor: req.user._id };

        const [totalListings, availableListings, completedDonations] =
            await Promise.all([
                Food.countDocuments(foodFilter),
                Food.countDocuments({
                    ...foodFilter,
                    status: { $in: ["Available", "Partially Reserved"] },
                    expiryDate: { $gt: new Date() }
                }),
                Food.countDocuments({
                    ...foodFilter,
                    status: "Completed"
                })
            ]);

        const requestFilter = isAdmin
            ? {}
            : { requester: req.user._id };

        const totalRequests = await FoodRequest.countDocuments(requestFilter);

        const successfulRequests = await FoodRequest.countDocuments({
            ...requestFilter,
            status: { $in: ["Approved", "Collected"] }
        });

        const quantityResult = await FoodRequest.aggregate([
            {
                $match: {
                    ...requestFilter,
                    status: { $in: ["Approved", "Collected"] }
                }
            },
            {
                $group: {
                    _id: null,
                    totalQuantity: { $sum: "$quantity" }
                }
            }
        ]);

        res.json({
            totalListings,
            availableListings,
            completedDonations,
            totalRequests,
            successfulRequests,
            approvedQuantity: quantityResult[0]?.totalQuantity || 0
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;