class DietScanner {
    constructor() {
        this.video = document.getElementById('camera');
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentStream = null;
        this.facingMode = 'environment';
        
        this.initializeElements();
        this.setupEventListeners();
        this.startCamera();
    }
    
    initializeElements() {
        this.captureBtn = document.getElementById('captureBtn');
        this.switchCameraBtn = document.getElementById('switchCameraBtn');
        this.resultsSection = document.getElementById('results');
        this.loading = document.getElementById('loading');
        this.analysisResults = document.getElementById('analysisResults');
        this.scanAgainBtn = document.getElementById('scanAgainBtn');
        this.loadingText = document.getElementById('loadingText');
        this.analysisSteps = document.getElementById('analysisSteps');
        
        // Filter elements
        this.veganFilter = document.getElementById('veganFilter');
        this.ketoFilter = document.getElementById('ketoFilter');
        this.glutenFilter = document.getElementById('glutenFilter');
    }
    
    setupEventListeners() {
        this.captureBtn.addEventListener('click', () => this.captureAndAnalyze());
        this.switchCameraBtn.addEventListener('click', () => this.switchCamera());
        this.scanAgainBtn.addEventListener('click', () => this.resetToScanner());
    }
    
    async startCamera() {
        try {
            if (this.currentStream) {
                this.currentStream.getTracks().forEach(track => track.stop());
            }
            
            const constraints = {
                video: {
                    facingMode: this.facingMode,
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            };
            
            this.currentStream = await navigator.mediaDevices.getUserMedia(constraints);
            this.video.srcObject = this.currentStream;
            
            this.captureBtn.disabled = false;
            this.switchCameraBtn.disabled = false;
        } catch (error) {
            console.error('Error accessing camera:', error);
            alert('Unable to access camera. Please ensure you have granted camera permissions.');
        }
    }
    
    switchCamera() {
        this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
        this.startCamera();
    }
    
    getActiveFilters() {
        const filters = [];
        if (this.veganFilter.checked) filters.push('vegan');
        if (this.ketoFilter.checked) filters.push('keto');
        if (this.glutenFilter.checked) filters.push('gluten-free');
        return filters;
    }
    
    captureImage() {
        this.canvas.width = this.video.videoWidth;
        this.canvas.height = this.video.videoHeight;
        this.ctx.drawImage(this.video, 0, 0);
        return this.canvas.toDataURL('image/jpeg', 0.8);
    }
    
    async captureAndAnalyze() {
        const imageDataUrl = this.captureImage();
        const activeFilters = this.getActiveFilters();
        
        // Show results section with loading
        this.resultsSection.style.display = 'block';
        this.loading.style.display = 'block';
        this.analysisResults.style.display = 'none';
        
        // Reset analysis steps
        document.querySelectorAll('.step').forEach(step => {
            step.classList.remove('active', 'completed');
        });
        
        // Scroll to results
        this.resultsSection.scrollIntoView({ behavior: 'smooth' });
        
        try {
            await this.performMultiStepAnalysis(imageDataUrl, activeFilters);
        } catch (error) {
            console.error('Analysis error:', error);
            this.showError('Failed to analyze product. Please try again.');
        }
    }
    
    async performMultiStepAnalysis(imageDataUrl, activeFilters) {
        // Step 1: Initial product identification
        this.updateAnalysisStep(1, 'Identifying product...');
        const initialScan = await this.performInitialScan(imageDataUrl, activeFilters);
        
        // Step 2: Detailed ingredient analysis
        this.updateAnalysisStep(2, 'Analyzing ingredients...');
        const ingredientAnalysis = await this.performIngredientAnalysis(imageDataUrl, initialScan, activeFilters);
        
        // Step 3: Cross-verification and company research
        this.updateAnalysisStep(3, 'Verifying results...');
        const finalAnalysis = await this.performFinalVerification(imageDataUrl, initialScan, ingredientAnalysis, activeFilters);
        
        this.displayResults(finalAnalysis, activeFilters);
    }
    
    updateAnalysisStep(stepNumber, message) {
        this.loadingText.textContent = message;
        
        // Mark previous steps as completed
        for (let i = 1; i < stepNumber; i++) {
            const step = document.getElementById(`step${i}`);
            step.classList.remove('active');
            step.classList.add('completed');
        }
        
        // Mark current step as active
        const currentStep = document.getElementById(`step${stepNumber}`);
        currentStep.classList.add('active');
    }
    
    async performInitialScan(imageDataUrl, activeFilters) {
        const filterText = activeFilters.length > 0 ? 
            `Focus on these dietary requirements: ${activeFilters.join(', ')}` :
            'Provide general product information';
            
        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: `You are a product identification expert. ${filterText}. Identify the product and provide basic information. Respond with JSON:
{
    "productName": "Product name",
    "brand": "Brand name",
    "category": "Product category",
    "visibleIngredients": "Any ingredients visible on packaging",
    "certifications": "Any dietary certifications visible",
    "initialAssessment": "Brief initial assessment for requested dietary filters"
}`
                },
                {
                    role: "user",
                    content: [
                        { type: "text", text: "Identify this product." },
                        { type: "image_url", image_url: { url: imageDataUrl } }
                    ]
                }
            ],
            json: true
        });
        
        return JSON.parse(completion.content);
    }
    
    async performIngredientAnalysis(imageDataUrl, initialScan, activeFilters) {
        const analysisPrompt = this.buildIngredientAnalysisPrompt(activeFilters);
        
        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: analysisPrompt
                },
                {
                    role: "user",
                    content: [
                        { 
                            type: "text", 
                            text: `Analyze ingredients for: ${initialScan.productName}. Initial scan found: ${JSON.stringify(initialScan)}` 
                        },
                        { type: "image_url", image_url: { url: imageDataUrl } }
                    ]
                }
            ],
            json: true
        });
        
        return JSON.parse(completion.content);
    }
    
    async performFinalVerification(imageDataUrl, initialScan, ingredientAnalysis, activeFilters) {
        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: `You are a dietary compliance verification expert. Cross-check the previous analysis and provide final verification. Include parent company research. Respond with JSON:
{
    "productName": "Final product name",
    "dietaryResults": {
        "vegan": {"status": "compliant|non-compliant|uncertain", "reason": "explanation"},
        "keto": {"status": "compliant|non-compliant|uncertain", "reason": "explanation"},
        "glutenFree": {"status": "compliant|non-compliant|uncertain", "reason": "explanation"}
    },
    "parentCompany": "Parent company name",
    "companyPolicies": {
        "vegan": {"hasPolicy": true|false, "details": "company vegan practices"},
        "keto": {"hasPolicy": true|false, "details": "company low-carb practices"},
        "glutenFree": {"hasPolicy": true|false, "details": "company gluten-free practices"}
    },
    "detailedAnalysis": "Comprehensive analysis including ingredients, manufacturing, certifications",
    "confidence": "high|medium|low"
}`
                },
                {
                    role: "user",
                    content: [
                        { 
                            type: "text", 
                            text: `Final verification for: ${initialScan.productName}. Previous analysis: ${JSON.stringify(ingredientAnalysis)}` 
                        },
                        { type: "image_url", image_url: { url: imageDataUrl } }
                    ]
                }
            ],
            json: true
        });
        
        return JSON.parse(completion.content);
    }
    
    buildIngredientAnalysisPrompt(activeFilters) {
        let prompt = "You are a detailed ingredient analysis expert. Analyze the product thoroughly for ";
        
        if (activeFilters.length === 0) {
            prompt += "general nutritional and ingredient information";
        } else {
            const filterDescriptions = {
                'vegan': 'animal-derived ingredients and processing aids',
                'keto': 'carbohydrate content, net carbs, and ketogenic compatibility',
                'gluten-free': 'gluten-containing grains, cross-contamination risks, and manufacturing processes'
            };
            
            prompt += activeFilters.map(filter => filterDescriptions[filter]).join(', ');
        }
        
        prompt += `. Respond with JSON:
{
    "ingredientsList": "Detailed ingredients found",
    "concerningIngredients": "Any problematic ingredients found",
    "manufacturingWarnings": "Cross-contamination or processing warnings",
    "certificationAnalysis": "Analysis of any certifications present",
    "nutritionalHighlights": "Key nutritional information relevant to dietary filters"
}`;
        
        return prompt;
    }
    
    displayResults(analysis, activeFilters) {
        // Mark final step as completed
        document.getElementById('step3').classList.remove('active');
        document.getElementById('step3').classList.add('completed');
        
        // Hide loading, show results
        this.loading.style.display = 'none';
        this.analysisResults.style.display = 'block';
        
        // Update product name
        document.getElementById('productName').textContent = analysis.productName || 'Product Analysis';
        
        // Display dietary results
        this.displayDietaryResults(analysis.dietaryResults, activeFilters);
        
        // Display company information
        this.displayCompanyInfo(analysis.parentCompany, analysis.companyPolicies, activeFilters);
        
        // Display detailed analysis
        document.getElementById('detailedAnalysis').innerHTML = `
            <div style="line-height: 1.6; color: #555;">
                ${analysis.detailedAnalysis}
                <div style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 8px;">
                    <strong>Analysis Confidence:</strong> ${analysis.confidence.toUpperCase()}
                </div>
            </div>
        `;
    }
    
    displayDietaryResults(dietaryResults, activeFilters) {
        const dietStatuses = document.getElementById('dietStatuses');
        let html = '';
        
        if (activeFilters.length === 0) {
            html = `<div class="diet-status general">
                <div style="font-size: 2rem; margin-bottom: 10px;">📋</div>
                <div style="font-size: 1.2rem; margin-bottom: 10px;">GENERAL PRODUCT SCAN</div>
                <div style="font-size: 0.9rem; font-weight: normal;">
                    Complete product analysis performed. Check detailed results below.
                </div>
            </div>`;
        } else {
            const dietConfig = {
                vegan: { icon: '🌱', name: 'VEGAN' },
                keto: { icon: '🥑', name: 'KETO' },
                glutenFree: { icon: '🌾', name: 'GLUTEN-FREE' }
            };
            
            activeFilters.forEach(filter => {
                const result = dietaryResults[filter] || dietaryResults[filter.replace('-', '')];
                if (result) {
                    const config = dietConfig[filter] || dietConfig[filter.replace('-', '')];
                    const statusIcon = result.status === 'compliant' ? '✅' : 
                                     result.status === 'non-compliant' ? '❌' : '⚠️';
                    const statusText = result.status === 'compliant' ? config.name + ' FRIENDLY' :
                                     result.status === 'non-compliant' ? 'NOT ' + config.name + ' FRIENDLY' :
                                     config.name + ' STATUS UNCERTAIN';
                    
                    html += `<div class="diet-status ${result.status}">
                        <div style="font-size: 1.5rem; margin-bottom: 8px;">${config.icon} ${statusIcon}</div>
                        <div style="font-size: 1rem; margin-bottom: 8px;">${statusText}</div>
                        <div style="font-size: 0.85rem; font-weight: normal; line-height: 1.4;">
                            ${result.reason}
                        </div>
                    </div>`;
                }
            });
        }
        
        dietStatuses.innerHTML = html;
    }
    
    displayCompanyInfo(parentCompany, companyPolicies, activeFilters) {
        let companyHtml = `<div style="margin-bottom: 15px;">
            <strong>Parent Company:</strong> ${parentCompany}
        </div>`;
        
        if (activeFilters.length > 0) {
            activeFilters.forEach(filter => {
                const policy = companyPolicies[filter] || companyPolicies[filter.replace('-', '')];
                if (policy) {
                    const icon = policy.hasPolicy ? '✅' : '⚠️';
                    const text = policy.hasPolicy ? 'Strong Policies' : 'Limited Practices';
                    const filterName = filter.charAt(0).toUpperCase() + filter.slice(1).replace('-', '-');
                    
                    companyHtml += `
                        <div style="margin-bottom: 15px;">
                            <span style="font-size: 1.1rem;">${icon}</span>
                            <strong> ${filterName} ${text}</strong>
                        </div>
                        <div style="line-height: 1.5; color: #666; margin-bottom: 15px;">
                            ${policy.details}
                        </div>
                    `;
                }
            });
        }
        
        document.getElementById('companyDetails').innerHTML = companyHtml;
    }
    
    showError(message) {
        this.loading.style.display = 'none';
        this.analysisResults.style.display = 'block';
        
        document.getElementById('productName').textContent = 'Analysis Error';
        document.getElementById('glutenStatus').innerHTML = `
            <div style="background: #f8d7da; color: #721c24; padding: 20px; border-radius: 10px;">
                ❌ ${message}
            </div>
        `;
        document.getElementById('companyDetails').innerHTML = '';
        document.getElementById('keyFindings').innerHTML = '';
    }
    
    resetToScanner() {
        this.resultsSection.style.display = 'none';
        document.querySelector('.scanner-section').scrollIntoView({ behavior: 'smooth' });
    }
}

// Initialize the scanner when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new DietScanner();
});