// Database operations module
class DatabaseManager {
    constructor() {
        this.room = new WebsimSocket();
        this.recordsUnsubscribe = null;
    }

    async saveRecord(level, time) {
        const currentUser = await window.websim.getCurrentUser();
        if (!currentUser || !currentUser.username) return;

        const collection = this.room.collection('speedrun_record_v1');
        const myRecordsForLevel = collection.filter({
            username: currentUser.username,
            level_number: level
        }).getList();

        if (myRecordsForLevel.length > 0) {
            myRecordsForLevel.sort((a,b) => a.time - b.time);
            const bestRecord = myRecordsForLevel[0];

            if (time < bestRecord.time) {
                await collection.update(bestRecord.id, { time: time });
                // delete other records for this level for this user, if any
                for (let i = 1; i < myRecordsForLevel.length; i++) {
                    await collection.delete(myRecordsForLevel[i].id);
                }
            }
        } else {
            // no record for this level yet
            await collection.create({
                level_number: level,
                time: time,
            });
        }
    }

    async viewRecords() {
        const recordsList = document.getElementById('recordsList');
        recordsList.innerHTML = '<h3>Personal Records</h3>';

        if (this.recordsUnsubscribe) {
            this.recordsUnsubscribe();
        }

        const currentUser = await window.websim.getCurrentUser();
        if (!currentUser || !currentUser.username) {
            recordsList.innerHTML += '<p>Could not load records.</p>';
            return;
        }

        this.recordsUnsubscribe = this.room.collection('speedrun_record_v1')
            .filter({ username: currentUser.username })
            .subscribe(userRecords => {
                recordsList.innerHTML = '<h3>Personal Records</h3>';
                
                if (userRecords.length === 0) {
                    recordsList.innerHTML += '<p>No records yet. Go race!</p>';
                    return;
                }

                userRecords.sort((a, b) => parseInt(a.level_number) - parseInt(b.level_number));
                
                userRecords.forEach(record => {
                    const div = document.createElement('div');
                    div.className = 'level-record';
                    div.innerHTML = `
                        <span>Level ${record.level_number}</span>
                        <span>${record.time.toFixed(2)}s</span>
                    `;
                    recordsList.appendChild(div);
                });
            });
    }

    stopRecordsSubscription() {
        if (this.recordsUnsubscribe) {
            this.recordsUnsubscribe();
            this.recordsUnsubscribe = null;
            document.getElementById('recordsList').innerHTML = '';
        }
    }

    async generateLevel(levelNum) {
        const terrainData = TerrainGenerator.generateTerrainData(levelNum);
        
        const levelData = await this.room.collection('level').create({
            level_number: levelNum,
            terrain_data: terrainData,
            difficulty: Math.min(levelNum * 0.1, 10)
        });
        
        return levelData;
    }

    async loadLevel(levelNum) {
        let levelData;
        
        if (levelNum > 1000) {
            // Prestige mode - use level 1 but faster
            const level1Records = this.room.collection('level').filter({ level_number: 1 }).getList();
            levelData = level1Records.find(l => l.level_number === 1);
        } else {
            const levels = this.room.collection('level').filter({ level_number: levelNum }).getList();
            levelData = levels.find(l => l.level_number === levelNum);
        }
        
        if (!levelData && levelNum <= 1000) {
            // Generate new level
            levelData = await this.generateLevel(levelNum);
        }
        
        return levelData;
    }
}