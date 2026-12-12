const mongoose = require("mongoose");

const imageSchema = new mongoose.Schema({
    image: {
        type: String,
        required: true,
    },

    fileId: {
        type: String,
        required: true,
    },
});

const Image = mongoose.model("image", imageSchema);

module.exports={
    Image
}