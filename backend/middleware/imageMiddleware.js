const multer = require("multer")

const storage = multer.memoryStorage();

 const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024,
    },

    fileFilter: (req, file, cb) => {
        const filetype = [
            "image/jpeg",
            "image/png",
            "image/gif"
        ];

        if (filetype.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Invalid file type"), false);
        }
    }
});

module.exports={
    upload
}