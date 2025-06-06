// UI management module
class UIManager {
    constructor() {
        this.joystick = null;
        this.setupMobileControls();
    }

    setupMobileControls() {
        // Mobile controls
        if (window.innerWidth <= 768) {
            const joystickZone = document.createElement('div');
            joystickZone.style.cssText = `
                position: absolute;
                bottom: 50px;
                left: 50px;
                width: 150px;
                height: 150px;
                z-index: 150;
                border-radius: 50%;
                background: rgba(255,255,255,0.1);
                border: 2px solid rgba(255,255,255,0.3);
            `;
            document.body.appendChild(joystickZone);
            
            this.joystick = nipplejs.create({
                zone: joystickZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00ff88'
            });
        }
    }

    updateUI(gameState) {
        document.getElementById('speed').textContent = `Speed: ${gameState.speed.toFixed(0)} km/h`;
        document.getElementById('timer').textContent = `Time: ${gameState.time.toFixed(1)}s`;
    }
    
    updateLevelInfo(gameState) {
        const prestige = gameState.prestige > 0 ? ` (Prestige ${gameState.prestige})` : '';
        document.getElementById('levelInfo').innerHTML = `
            <div>Level ${gameState.level}${prestige}</div>
            <div>Race to the portal!</div>
        `;
    }

    showStartScreen() {
        document.getElementById('startScreen').style.display = 'flex';
    }

    hideStartScreen() {
        document.getElementById('startScreen').style.display = 'none';
    }

    showLevelInfo() {
        document.getElementById('levelInfo').style.display = 'block';
    }

    hideLevelInfo() {
        document.getElementById('levelInfo').style.display = 'none';
    }

    showPauseMenu() {
        document.getElementById('pauseMenu').style.display = 'block';
    }

    hidePauseMenu() {
        document.getElementById('pauseMenu').style.display = 'none';
    }

    showLevelComplete(level, time) {
        document.getElementById('levelInfo').innerHTML = `
            <div>Level ${level} Complete!</div>
            <div>Time: ${time.toFixed(2)}s</div>
            <div>Loading next level...</div>
        `;
        this.showLevelInfo();
    }

    getJoystick() {
        return this.joystick;
    }
}

