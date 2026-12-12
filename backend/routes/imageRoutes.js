const express = require("express")

const {imagecontroller} = require("../controllers/imageController");
const { upload } = require("../middleware/imageMiddleware");

const router = express.Router();

router.post("/upload", upload.single("image"), imagecontroller);

module.exports=router
