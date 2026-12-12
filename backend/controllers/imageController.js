
const Image = require("../models/image_model");
const images = require("../services/image_services")

 async function imagecontroller(req, res) {
    try {

        if (!req.file) {
            return res.status(400).json({
                message: "Please upload a file."
            });
        }

        console.log(req.file);

        const response = await images(
            req.file.buffer,
            req.file.originalname
        );

        const sendData = await Image.create({
            image: response.url,
            fileId: response.fileId
        });

        res.status(201).json({
            message: "File uploaded successfully",
            sendData
        });

    } catch (error) {

        res.status(500).json({
            message: error.message
        });

    }
}

module.exports={
    imagecontroller
}