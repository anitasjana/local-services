import ImageKit, { toFile } from "@imagekit/nodejs";

const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;

if (!privateKey) {
    throw new Error("Private key is missing");
}

const imagekit = new ImageKit({
    privateKey: privateKey
});

export async function images(buffer, filename) {

    const response = await imagekit.files.upload({
        file: await toFile(buffer, filename),
        fileName: filename,
        folder: "store-img"
    });

    return {
        url: response.url,
        fileId: response.fileId
    };
}