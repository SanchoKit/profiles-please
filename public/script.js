document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const loginScreen = document.getElementById('login-screen');
    const gameScreen = document.getElementById('game-screen');
    const shutter = document.getElementById('shutter');
    const entrantAvatar = document.getElementById('entrant-avatar');
    const passport = document.getElementById('passport');
    const passportName = document.getElementById('passport-name');
    const passportId = document.getElementById('passport-id');
    const passportPhoto = document.getElementById('passport-photo');
    const dialogueText = document.getElementById('dialogue-text');
    const stampApprove = document.getElementById('stamp-approve');
    const stampDeny = document.getElementById('stamp-deny');
    const stampBar = document.getElementById('stamp-bar');
    const documentsContainer = document.getElementById('documents-container');
    const rulebook = document.getElementById('rulebook');
    const dailyRuleText = document.getElementById('daily-rule-text');
    const passportLevel = document.getElementById('passport-level');
    
    // --- New DOM Elements ---
    const citationPaper = document.getElementById('citation-paper');
    const citationReason = document.getElementById('citation-reason');

    // --- New DOM Elements (Menu & HUD) ---
    const mainMenu = document.getElementById('main-menu');
    const btnFreeMode = document.getElementById('btn-free-mode');
    const btnChallengeMode = document.getElementById('btn-challenge-mode');
    const gameOverScreen = document.getElementById('game-over-screen');
    const finalScoreDisplay = document.getElementById('final-score');
    const btnReturnMenu = document.getElementById('btn-return-menu');
    const hudBar = document.getElementById('hud-bar');
    const timerDisplay = document.getElementById('timer-display');
    const scoreDisplay = document.getElementById('score-display');
    const livesDisplay = document.getElementById('lives-display');
    const identityRecord = document.getElementById('identity-record');
    const recordName = document.getElementById('record-name');
    const recordLevel = document.getElementById('record-level');
    const recordStatus = document.getElementById('record-status');

    // --- Game State ---
    let friends = [];
    let currentEntrantIndex = -1;
    let isProcessing = false;
    let currentStamp = null; // 'approve' or 'deny' or null
    let decision = null; // 'approved' or 'denied' or null
    let dailyRule = "";
    let currentEntrantData = null; // Stores the "Real" data
    let citationCount = 0;
    
    // --- Mode State ---
    let gameMode = 'free'; // 'free' or 'challenge'
    let score = 0;
    let lives = 3;
    let timeLeft = 120;
    let timerInterval = null;
    let isForged = false;


    // --- Rules System ---
    const ruleTemplates = [
        { text: "Deny if Steam ID ends with an ODD number.", type: "id_odd" },
        { text: "Deny if Steam ID ends with an EVEN number.", type: "id_even" },
        { text: "Deny if Name starts with a VOWEL.", type: "name_vowel" },
        { text: "Deny if Level is less than 10.", type: "level_low" },
        { text: "Allow only if Level is greater than 50.", type: "level_high" },
        { text: "Deny if Name is longer than 10 characters.", type: "name_long" },
        { text: "Deny if Status is Offline.", type: "status_offline" }
    ];

    function generateDailyRule() {
        const randomIndex = Math.floor(Math.random() * ruleTemplates.length);
        dailyRule = ruleTemplates[randomIndex];
        dailyRuleText.textContent = dailyRule.text;
        console.log("Daily Rule:", dailyRule.text);
    }

    // --- Sound Manager ---
    const sounds = {
        shutter: new Audio('/sounds/shutter_open.mp3'), // Reusing for close for now
        step: new Audio('/sounds/step.mp3'),
        paper: new Audio('/sounds/paper_slide.mp3'),
        stamp: new Audio('/sounds/stamp.mp3'),
        stamp_down: new Audio('/sounds/stamp_down.mp3'),
        time_end: new Audio('/sounds/time_end.mp3'),
        click: new Audio('/sounds/ui_click.mp3'),
        next: new Audio('/sounds/voice_next.mp3')
    };

    function playSound(name) {
        if (sounds[name]) {
            sounds[name].currentTime = 0;
            sounds[name].play().catch(e => console.log("Audio play failed (user interaction needed first):", e));
        }
    }

    // --- Initialization ---
    console.log("Checking authentication status...");
    
    // Rulebook Interaction
    rulebook.addEventListener('click', () => {
        rulebook.classList.toggle('open');
        playSound('paper');
    });

    // --- Menu Event Listeners ---
    if (btnFreeMode) {
        btnFreeMode.addEventListener('click', () => {
            gameMode = 'free';
            mainMenu.classList.add('hidden');
            gameScreen.classList.remove('hidden');
            playSound('click');
            startGame();
        });
    }

    if (btnChallengeMode) {
        btnChallengeMode.addEventListener('click', () => {
            gameMode = 'challenge';
            mainMenu.classList.add('hidden');
            gameScreen.classList.remove('hidden');
            playSound('click');
            startGame();
        });
    }

    if (btnReturnMenu) {
        btnReturnMenu.addEventListener('click', () => {
            gameOverScreen.classList.add('hidden');
            mainMenu.classList.remove('hidden');
            playSound('click');
        });
    }

    fetch('/api/user')
        .then(res => res.json())
        .then(user => {
            console.log("User data received:", user);
            if (user && user.id) {
                console.log("User is logged in. Showing Main Menu.");
                loginScreen.classList.add('hidden');
                mainMenu.classList.remove('hidden');
            } else {
                console.log("User is NOT logged in.");
            }
        })
        .catch(err => console.error("Error fetching user:", err));

    function startGame() {
        dialogueText.textContent = "Loading Steam Friends...";
        generateDailyRule();

        // Reset State
        citationCount = 0;
        
        if (gameMode === 'challenge') {
            score = 0;
            lives = 3;
            timeLeft = 120; // 2 minutes
            hudBar.classList.remove('hidden');
            identityRecord.classList.remove('hidden');
            updateHUD();
            startTimer();
        } else {
            hudBar.classList.add('hidden');
            identityRecord.classList.add('hidden');
            if (timerInterval) clearInterval(timerInterval);
        }
        
        // Default dummy data
        const dummyFriends = [{
            personaname: "Jorji Costava",
            steamid: "ARSTOTZKA-GREATEST",
            avatar: "https://avatars.akamai.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb.jpg",
            avatarfull: "https://avatars.akamai.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg"
        }];

        fetch('/api/friends')
            .then(res => {
                if (!res.ok) throw new Error('Network response was not ok');
                return res.json();
            })
            .then(data => {
                friends = data;
                console.log("Friends loaded:", friends ? friends.length : 0);
                
                if (!friends || friends.length === 0) {
                    console.log("No friends found. Using dummy data.");
                    friends = dummyFriends;
                    dialogueText.textContent = "No online friends. (Simulated Mode)";
                } else {
                    dialogueText.textContent = "Click Shutter to Open";
                }
                enableShutter();
            })
            .catch(err => {
                dialogueText.textContent = "Connection Error. (Simulated Mode)";
                console.error("Fetch error:", err);
                friends = dummyFriends;
                enableShutter();
            });
    }

    function startTimer() {
        if (timerInterval) clearInterval(timerInterval);
        timerInterval = setInterval(() => {
            timeLeft--;
            updateHUD();
            if (timeLeft <= 0) {
                endGame();
            }
        }, 1000);
    }

    function updateHUD() {
        const minutes = Math.floor(timeLeft / 60);
        const seconds = timeLeft % 60;
        timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        scoreDisplay.textContent = score;
        livesDisplay.textContent = "❤️".repeat(lives);
    }

    function endGame() {
        clearInterval(timerInterval);
        gameScreen.classList.add('hidden');
        gameOverScreen.classList.remove('hidden');
        finalScoreDisplay.textContent = `SCORE: ${score}`;
        
        if (timeLeft <= 0) {
            playSound('time_end');
        } else {
            playSound('shutter'); // Game over by lives
        }
    }


    function enableShutter() {
        shutter.classList.add('closed');
        shutter.style.cursor = 'pointer';
        shutter.onclick = nextEntrant;
    }

    // --- Game Loop ---

    function nextEntrant() {
        if (isProcessing) return;
        
        // Open Shutter
        if (shutter.classList.contains('closed')) {
            playSound('shutter');
            playSound('next');
            
            currentEntrantIndex++;
            if (currentEntrantIndex >= friends.length) {
                dialogueText.textContent = "No more entrants.";
                return;
            }

            const entrant = friends[currentEntrantIndex];
            setupEntrant(entrant);

            shutter.classList.remove('closed');
            dialogueText.textContent = "Papers, please.";
            
            // Reset State
            decision = null;
            clearStamps();
            
            // Animation Sequence
            entrantAvatar.style.opacity = 0;
            setTimeout(() => {
                playSound('step');
                entrantAvatar.style.opacity = 1;
                
                // Hand over passport
                setTimeout(() => {
                    playSound('paper');
                    showPassport(entrant);
                    isProcessing = true;
                }, 800);
            }, 500);
        }
    }

    function setupEntrant(entrant) {
        entrantAvatar.src = entrant.avatarfull;
        
        // Randomize Outfit
        const body = document.getElementById('entrant-body');
        body.className = ''; // Reset classes
        const outfits = ['suit', 'hoodie', 'military', 'coat', 'shirt'];
        const randomOutfit = outfits[Math.floor(Math.random() * outfits.length)];
        body.classList.add(randomOutfit);

        // Reset position for new entrant (walk in from right)
        const entrantArea = document.getElementById('entrant-area');
        entrantArea.style.transition = 'none'; // Disable transition for instant reset
        entrantArea.style.transform = 'translateX(150%)'; // Start off-screen right
        
        // Force reflow
        void entrantArea.offsetWidth;
        
        // Animate in
        entrantArea.style.transition = 'transform 1.5s cubic-bezier(0.45, 0, 0.55, 1)';
        entrantArea.style.transform = 'translateX(-50%)'; // Walk to center
    }

    function showPassport(entrant) {
        // Fetch Real Data
        fetch(`/api/player/${entrant.steamid}`)
            .then(res => res.json())
            .then(data => {
                passport.style.display = 'flex'; // Flex to show content
                passportPhoto.src = entrant.avatar;
                
                // Use Real Data
                const realLevel = data.level;
                const realStatus = data.status;

                // Store Truth
                currentEntrantData = {
                    ...entrant,
                    realLevel: realLevel,
                    realStatus: realStatus
                };

                // Challenge Mode Logic
                let displayLevel = realLevel;
                let displayStatus = realStatus;
                let displayName = entrant.personaname;
                isForged = false;

                if (gameMode === 'challenge') {
                    // 40% chance of forgery
                    if (Math.random() < 0.4) {
                        isForged = true;
                        const forgeryType = Math.floor(Math.random() * 3);
                        if (forgeryType === 0) {
                            // Fake Level
                            displayLevel = realLevel + Math.floor(Math.random() * 10) + 1;
                        } else if (forgeryType === 1) {
                            // Fake Status
                            displayStatus = (realStatus === 'Online') ? 'Offline' : 'Online';
                        } else {
                            // Fake Name (Typos)
                            displayName = displayName + " (FAKE)"; // Obvious fake for now
                        }
                    }
                    
                    // Populate Identity Record (Truth)
                    recordName.textContent = entrant.personaname;
                    recordLevel.textContent = realLevel;
                    recordStatus.textContent = realStatus;
                }

                // Update Passport UI (Possibly Fake)
                passportName.textContent = displayName;
                passportId.textContent = entrant.steamid;
                passportLevel.textContent = displayLevel;
                document.getElementById('passport-status').textContent = displayStatus;
                
                // Randomize position on desk
                passport.style.top = (50 + Math.random() * 50) + 'px';
                passport.style.left = (150 + Math.random() * 100) + 'px';
                passport.style.transform = `rotate(${Math.random() * 10 - 5}deg)`;
            })
            .catch(err => {
                console.error("Error fetching player details:", err);
                // Fallback if error
                passport.style.display = 'flex';
                passportName.textContent = entrant.personaname;
                passportId.textContent = entrant.steamid;
                passportPhoto.src = entrant.avatar;
                passportLevel.textContent = "???";
                document.getElementById('passport-status').textContent = "Unknown";
                
                currentEntrantData = {
                    ...entrant,
                    realLevel: 0,
                    realStatus: 'Offline'
                };
            });
    }


    function clearStamps() {
        const marks = document.querySelectorAll('.stamp-mark');
        marks.forEach(m => m.remove());
    }

    // --- Interaction: Drag and Drop ---
    let activeDragItem = null;
    let initialX, initialY, currentX, currentY;
    let xOffset = 0, yOffset = 0;

    // Make documents draggable
    document.querySelectorAll('.document').forEach(doc => {
        doc.addEventListener('mousedown', dragStart);
    });

    document.addEventListener('mouseup', dragEnd);
    document.addEventListener('mousemove', drag);

    function dragStart(e) {
        // If we are in "stamping mode", don't drag
        if (currentStamp) return;

        initialX = e.clientX - xOffset;
        initialY = e.clientY - yOffset;

        if (e.target.closest('.document')) {
            activeDragItem = e.target.closest('.document');
            
            // Calculate offset relative to the element's current transform
            const rect = activeDragItem.getBoundingClientRect();
            // We need to handle the absolute positioning logic carefully
            // For simplicity, we'll just use the mouse delta
            xOffset = e.clientX - activeDragItem.offsetLeft;
            yOffset = e.clientY - activeDragItem.offsetTop;
        }
    }

    const giveOverlay = document.getElementById('give-overlay');

    function dragEnd(e) {
        initialX = currentX;
        initialY = currentY;
        
        if (activeDragItem) {
            activeDragItem.style.zIndex = ''; // Reset z-index
        }
        
        if (activeDragItem === passport) {
            // Check if dropped in the "Give Back" zone (top half of screen)
            const rect = passport.getBoundingClientRect();
            const gameRect = document.getElementById('game-container').getBoundingClientRect();
            
            // Calculate relative top position within game container
            const relativeTop = rect.top - gameRect.top;
            
            // If dragged above the desk (approx < 450px for 900px height)
            if (relativeTop < 450) {
                if (decision) {
                    // Hand over
                    returnPassport();
                } else {
                    // Not stamped yet
                    dialogueText.textContent = "Must stamp before returning.";
                    // Push back to desk safely
                    passport.style.transition = 'all 0.5s ease-out';
                    passport.style.top = '50px';
                    passport.style.left = '50%';
                    passport.style.transform = 'translateX(-50%) rotate(-2deg)';
                    
                    setTimeout(() => { 
                        passport.style.transition = ''; 
                    }, 500);
                }
            }
        }
        
        activeDragItem = null;
        giveOverlay.classList.remove('visible');
    }

    function drag(e) {
        if (activeDragItem) {
            e.preventDefault();
            currentX = e.clientX - xOffset;
            currentY = e.clientY - yOffset;

            activeDragItem.style.left = `${currentX}px`;
            activeDragItem.style.top = `${currentY}px`;
            // Ensure dragged item is on top of EVERYTHING
            activeDragItem.style.zIndex = '1000';
            
            // Show "Give" overlay if dragging passport near top
            if (activeDragItem === passport) {
                const rect = activeDragItem.getBoundingClientRect();
                const gameRect = document.getElementById('game-container').getBoundingClientRect();
                // Adjusted detection zone to be closer to the ledge
                // Since overlay is now in booth view, we check if we are near the top half
                if (rect.top - gameRect.top < 450) {
                    giveOverlay.classList.add('visible');
                } else {
                    giveOverlay.classList.remove('visible');
                }
            }
        }
    }

    // --- Interaction: Stamping ---
    
    // Toggle Stamp Mode
    function toggleStampMode(type) {
        playSound('click');
        if (currentStamp === type) {
            // Cancel stamp
            currentStamp = null;
            stampApprove.classList.remove('active');
            stampDeny.classList.remove('active');
            stampBar.classList.remove('open');
        } else {
            // Activate stamp
            currentStamp = type;
            
            stampApprove.classList.remove('active');
            stampDeny.classList.remove('active');
            if (type === 'approve') stampApprove.classList.add('active');
            if (type === 'deny') stampDeny.classList.add('active');
            
            // Keep bar open
            stampBar.classList.add('open');
        }
    }

    // Stamp Bar Interaction
    stampBar.addEventListener('mouseenter', () => {
        // No sound on hover
    });

    stampApprove.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent triggering other clicks
        toggleStampMode('approve');
    });
    stampDeny.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStampMode('deny');
    });

    // Apply Stamp
    passport.addEventListener('click', (e) => {
        if (currentStamp) {
            playSound('stamp_down');
            
            // Create visual mark
            const mark = document.createElement('div');
            mark.classList.add('stamp-mark', currentStamp);
            // No text content needed anymore
            
            // Position relative to passport
            const rect = passport.getBoundingClientRect();
            // Center the mark on the click
            // We want the mark to appear exactly where clicked.
            // The click event (e.clientX, e.clientY) is the center point of the stamp action.
            // So we position the mark's center at that point.
            
            const markWidth = 140; // Approximate width of ink mark
            const markHeight = 60; // Approximate height of ink mark
            
            // Calculate position relative to the passport-inner container
            // We need to account for the passport's rotation and position if we were appending to body,
            // but since we append to .document-inner, we need coordinates relative to that.
            
            // However, .document-inner is inside a rotated parent (.document).
            // The simplest way to get "exact spot" is to use the event coordinates relative to the target element.
            
            // Get the bounding rect of the element we are clicking (the passport or inner doc)
            const targetRect = e.currentTarget.getBoundingClientRect();
            
            // Calculate click position relative to the top-left of the element
            const clickX = e.clientX - targetRect.left;
            const clickY = e.clientY - targetRect.top;
            
            // Center the image on that click
            const x = clickX - (markWidth / 2);
            const y = clickY - (markHeight / 2);
            
            mark.style.left = `${x}px`;
            mark.style.top = `${y}px`;
            
            // Random rotation for realism
            mark.style.transform = `rotate(${Math.random() * 4 - 2}deg)`;

            // Add to passport inner container so it moves with it
            // Note: e.currentTarget is 'passport' (the .document div)
            passport.querySelector('.document-inner').appendChild(mark);
            
            // Screen Shake Effect
            const gameContainer = document.getElementById('game-container');
            gameContainer.style.transform = `translate(${Math.random() * 4 - 2}px, ${Math.random() * 4 - 2}px)`;
            setTimeout(() => {
                gameContainer.style.transform = 'none';
            }, 50);
            
            // Logic for decision
            if (currentStamp === 'approve') {
                decision = 'approved';
                dialogueText.textContent = "Cause no trouble.";
            } else {
                decision = 'denied';
                dialogueText.textContent = "Entry denied.";
            }
            
            // No auto-finish anymore. User must return passport.
        }
    });

    function returnPassport() {
        playSound('paper');
        // Animate moving to entrant (upwards)
        passport.style.transition = 'all 0.5s ease-in-out';
        // Move to the "counter" level, not too high
        passport.style.top = '-60px'; 
        passport.style.left = '50%';
        // Scale down to look like it's further away on the counter
        passport.style.transform = 'translate(-50%, 0) scale(0.6)';
        // Ensure it's above the desk but below the "glass" if we had one
        passport.style.zIndex = '100'; 
        
        setTimeout(() => {
            finishEntrant();
        }, 500);
    }

    function finishEntrant() {
        if (!decision) return;
        
        // Check for mistakes
        checkForCitation();

        // Hide passport after animation
        passport.style.display = 'none'; 
        passport.style.transition = ''; // Reset transition
        passport.style.transform = 'rotate(-2deg)'; // Reset transform
        
        setTimeout(() => {
            playSound('step');
            // Walk away animation
            const entrantArea = document.getElementById('entrant-area');
            entrantArea.style.transform = 'translateX(-200%)'; // Walk left
            
            setTimeout(() => {
                playSound('shutter');
                shutter.classList.add('closed');
                isProcessing = false;
                dialogueText.textContent = "Click Shutter to Open";
                clearStamps();
                decision = null;
                currentEntrantData = null;
            }, 1000);
        }, 500);
    }

    // --- Citation System ---
    function checkForCitation() {
        if (!decision || !currentEntrantData) return;

        if (gameMode === 'challenge') {
            // Challenge Mode Logic
            let correctDecision = isForged ? 'denied' : 'approved';
            
            if (decision === correctDecision) {
                // Correct
                score += 100;
                timeLeft += 5; // Bonus time
                playSound('click'); // Success sound
            } else {
                // Wrong
                lives--;
                playSound('shutter'); // Fail sound
                issueCitation(isForged ? "Missed Forgery" : "False Accusation");
                if (lives <= 0) {
                    endGame();
                }
            }
            updateHUD();
            return;
        }

        const d = currentEntrantData;
        const rule = dailyRule;

        // Check Rule Validity based on REAL DATA
        let shouldDeny = false;
        let reason = "";

        // Check Daily Rule
        switch (rule.type) {
            case 'id_odd':
                // SteamID is string, check last char
                if (parseInt(d.steamid.slice(-1)) % 2 !== 0) { shouldDeny = true; reason = "ID ends with ODD"; }
                break;
            case 'id_even':
                if (parseInt(d.steamid.slice(-1)) % 2 === 0) { shouldDeny = true; reason = "ID ends with EVEN"; }
                break;
            case 'name_vowel':
                if (/^[AEIOUaeiou]/.test(d.personaname)) { shouldDeny = true; reason = "Name starts with VOWEL"; }
                break;
            case 'level_low':
                if (d.realLevel < 10) { shouldDeny = true; reason = "Level too LOW"; }
                break;
            case 'level_high':
                // "Allow only if Level > 50" -> Deny if Level <= 50
                if (d.realLevel <= 50) { shouldDeny = true; reason = "Level too LOW"; }
                break;
            case 'name_long':
                if (d.personaname.length > 10) { shouldDeny = true; reason = "Name too LONG"; }
                break;
            case 'status_offline':
                if (d.realStatus === 'Offline') { shouldDeny = true; reason = "Status OFFLINE"; }
                break;
        }

        // Evaluate Decision
        if (shouldDeny && decision === 'approved') {
            issueCitation(reason);
        } else if (!shouldDeny && decision === 'denied') {
            issueCitation("Applicant Clear");
        }
    }


    function issueCitation(reasonText) {
        citationCount++;
        citationReason.textContent = reasonText;
        
        const penaltyEl = document.getElementById('citation-penalty');
        if (citationCount <= 2) {
            penaltyEl.innerHTML = "WARNING ISSUED<br>NO PENALTY";
        } else {
            penaltyEl.innerHTML = "PENALTY ASSESSED<br>5 CREDITS";
        }

        playSound('paper'); // Reuse paper sound
        
        citationPaper.classList.add('printing');
        
        // Hide after a while
        setTimeout(() => {
            citationPaper.classList.remove('printing');
        }, 5000);
    }

});
