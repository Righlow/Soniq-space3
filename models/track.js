const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
    filety: String,
    uploadedBy: String
    
});

const Room = mongoose.model('Room', roomSchema);

async function createRoom(roomName, username) {
    const room = new Room({
        roomName,
        createdBy: username
    });
    return await room.save();
}

module.exports = {
    createRoom
};
