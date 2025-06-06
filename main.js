// Main entry point
let game;

// Global functions for HTML event handlers
async function startGame() {
    await game.startGame();
}

function resumeGame() {
    game.resumeGame();
}

async function viewRecords() {
    await game.databaseManager.viewRecords();
}

function restartLevel() {
    game.restartLevel();
}

// Initialize when page loads
window.addEventListener('load', async () => {
    game = new GameManager();
    await game.init();
});