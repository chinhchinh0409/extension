document.addEventListener("DOMContentLoaded", async () => {
    // ===== LOGIN LOGIC =====
  const loginModal = document.getElementById('loginModal');
  const loginBtn = document.getElementById('loginBtn');
  const loginError = document.getElementById('loginError');
  function showLoginModal() {
    loginModal.style.display = 'block';
    document.body.style.overflow = 'hidden';
    // Ẩn toàn bộ giao diện khác
    Array.from(document.body.children).forEach(el => {
      if (el !== loginModal) el.style.pointerEvents = 'none';
    });
  }
  function hideLoginModal() {
    loginModal.style.display = 'none';
    document.body.style.overflow = '';
    Array.from(document.body.children).forEach(el => {
      el.style.pointerEvents = '';
    });
  }
  function setLoginInfo(username, token) {
    localStorage.setItem('aiimg_username', username);
    localStorage.setItem('aiimg_token', token);
  }
  function getLoginInfo() {
    return {
      username: localStorage.getItem('aiimg_username'),
      token: localStorage.getItem('aiimg_token')
    };
  }
  function logout() {
    localStorage.removeItem('aiimg_username');
    localStorage.removeItem('aiimg_token');
    location.reload();
  }

  // Kiểm tra trạng thái đăng nhập
  const API_BASE_URL = window.APP_CONFIG.API_BASE_URL;
  const { username, token } = getLoginInfo();
  if (!username || !token) {
    showLoginModal();
  }

  loginBtn.onclick = async () => {
    const u = document.getElementById('loginUsername').value.trim();
    const p = document.getElementById('loginPassword').value.trim();
    loginError.style.display = 'none';
    if (!u || !p) {
      loginError.textContent = "Vui lòng nhập đầy đủ thông tin!";
      loginError.style.display = 'block';
      return;
    }
    loginBtn.innerText = "⏳ Đang đăng nhập...";
    loginBtn.disabled = true;
    try {
      const res = await fetch(`${API_BASE_URL}/login_tool`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, password: p })
      });
      const data = await res.json();
      if (res.ok && data.token && data.ma_nv) {
        setLoginInfo(u, data.token);
        hideLoginModal();
        location.reload();
      } else {
        loginError.textContent = data.error || "Đăng nhập thất bại!";
        loginError.style.display = 'block';
      }
    } catch (err) {
      loginError.textContent = "Lỗi kết nối server!";
      loginError.style.display = 'block';
    } finally {
      loginBtn.innerText = "Đăng nhập";
      loginBtn.disabled = false;
    }
  };

  // Hàm lấy headers cho các API cần xác thực
  function getAuthHeaders() {
    const { username, token } = getLoginInfo();
    return {
      "Content-Type": "application/json",
      "X-Username": username || "",
      "Authorization": "Bearer " + (token || "")
    };
  }
  const $ = id => document.getElementById(id);
  let cropperInstance = null;
  let croppedDataUrl = null;
  
  // Config storage
  let currentConfig = {
    topic: "",
    keywords: [] // Changed from keyword to keywords array
  };

  const params = new URLSearchParams(window.location.search);
  const imageUrlFromQS = params.get("imageUrl");

  if (imageUrlFromQS) {
    try {
      const blob = await fetch(imageUrlFromQS).then(res => res.blob());
      const objectUrl = URL.createObjectURL(blob);
      $("imagePreview").src = objectUrl;
      $("imageUrl").textContent = imageUrlFromQS;
    } catch (err) {
      console.error("❌ Không load được ảnh:", err);
      $("imageUrl").textContent = "❌ Lỗi khi tải ảnh";
    }
  }

  // const API_BASE_URL = window.APP_CONFIG.API_BASE_URL;

  async function uploadToGCS(dataUrl) {
    const res = await fetch(`${API_BASE_URL}/upload_cropped_image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: dataUrl, username: username, token: token }),
    });
    const result = await res.json();
    if (result.url) return result.url;
    throw new Error("GCS upload failed.");
  }

  $("btnCrop").onclick = async () => {
    const image = $("imagePreview");
    if (!image.src) return alert("Vui lòng chọn ảnh trước khi crop");

    if (!cropperInstance) {
      cropperInstance = new Cropper(image, {
        viewMode: 1,
        autoCropArea: 1,
        responsive: true,
        movable: true,
        zoomable: true,
        scalable: true,
        cropBoxResizable: true,
      });
      $("btnCrop").innerText = "✅ Xác nhận Crop";
      return;
    }

    const canvas = cropperInstance.getCroppedCanvas({ width: 512, height: 512 });
    croppedDataUrl = canvas.toDataURL("image/png");
    $("imagePreview").src = croppedDataUrl;
    $("imageUrl").textContent = "⏳ Đang upload...";
    $("btnCrop").innerText = "📸 Crop lại";

    cropperInstance.destroy();
    cropperInstance = null;

    try {
      const gcsUrl = await uploadToGCS(croppedDataUrl);
      $("imageUrl").textContent = gcsUrl;
      chrome.storage.local.set({ croppedImageUrl: gcsUrl });
    } catch (err) {
      $("imageUrl").textContent = "❌ Upload GCS thất bại!";
      console.error("Upload lỗi:", err);
    }
  };

  console.log(API_BASE_URL);
  
  $("generatePrompt").addEventListener("click", async () => {
    const imageUrl = $("imageUrl").textContent;
    if (!imageUrl.startsWith("http")) return alert("Vui lòng crop ảnh trước!");

    $("generatePrompt").innerText = "⏳ Đang tạo prompt...";
    try {
      const styleType = $("styleType").value;
      const res = await fetch(`${API_BASE_URL}/gen_prompt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: imageUrl,
          style_type: styleType,
          username: username,
          token: token
        }),
      });
      const data = await res.json();
      $("promptBox").value = data.prompt || "Không tạo được prompt.";
    } catch (err) {
      $("promptBox").value = "❌ Lỗi khi gọi API tạo prompt.";
    } finally {
      $("generatePrompt").innerText = "Tạo prompt";
    }
  });

  // ============================
  // CONFIG SETTINGS FUNCTIONALITY
  // ============================
  
  // Update config status display
  function updateConfigStatus() {
    const statusEl = $("configStatus");
    if (currentConfig.topic || (currentConfig.keywords && currentConfig.keywords.length > 0)) {
      statusEl.className = "config-status has-config";
      const keywordCount = currentConfig.keywords ? currentConfig.keywords.length : 0;
      statusEl.innerHTML = `✅ Config set - Topic: "${currentConfig.topic}", Keywords: ${keywordCount} items`;
    } else {
      statusEl.className = "config-status no-config";
      statusEl.innerHTML = "❌ No configuration set. Click 'Config Settings' to set up.";
    }
  }

  // Save config to API
  async function saveConfigToAPI(configData) {
    
    if (!username) {
      throw new Error("Username is required. Please enter your username first.");
    }

    console.log("Saving config for username:", username, "Config:", configData);

    const res = await fetch(`${API_BASE_URL}/save_config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: username,
        topic: configData.topic,
        keywords: configData.keywords
      })
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status}: ${res.statusText} - ${errorText}`);
    }

    const result = await res.json();
    console.log("Save config result:", result);
    
    return result;
  }

  // Open config modal
  $("configBtn").onclick = () => {
    // Load current config into form
    $("configTopic").value = currentConfig.topic;
    $("configKeyword").value = currentConfig.keywords ? currentConfig.keywords.join(', ') : '';
    $("configModal").style.display = "block";
  };

  // Close config modal
  $("closeConfig").onclick = () => {
    $("configModal").style.display = "none";
  };

  $("cancelConfigBtn").onclick = () => {
    $("configModal").style.display = "none";
  };

  // Save config - ENHANCED VERSION
  $("saveConfigBtn").onclick = async () => {
    const topic = $("configTopic").value.trim();
    const keywordText = $("configKeyword").value.trim();
    
    // Parse keywords separated by commas
    const keywords = keywordText ? keywordText.split(',').map(k => k.trim()).filter(k => k.length > 0) : [];
    
    // Prepare config data
    const configData = {
      topic: topic,
      keywords: keywords
    };

    // Disable save button and show loading state
    const saveBtn = $("saveConfigBtn");
    const originalText = saveBtn.innerText;
    saveBtn.innerText = "⏳ Saving...";
    saveBtn.disabled = true;

    try {
      // Call API to save config
      await saveConfigToAPI(configData);
      
      // Update local config
      currentConfig.topic = topic;
      currentConfig.keywords = keywords;
      
      // Update UI
      updateConfigStatus();
      $("configModal").style.display = "none";
      
      // Show success message
      showMessage(`✅ Config saved successfully! Topic: "${topic}", Keywords: ${keywords.length} items`, "success");
      
    } catch (err) {
      console.error("Save config error:", err);
      showMessage(`❌ Failed to save config: ${err.message}`, "error");
    } finally {
      // Restore button state
      saveBtn.innerText = originalText;
      saveBtn.disabled = false;
    }
  };

  // ============================
  // VIEW CONFIG FUNCTIONALITY
  // ============================
  // Load config from API
// ============================
// VIEW CONFIG FUNCTIONALITY - UPDATED TO HANDLE ALL TOPICS
// ============================

// Load config from API
async function loadConfigFromAPI() {
  const configContent = document.getElementById("configViewContent");
  
  configContent.innerHTML = `
    <div class="message" style="text-align: center;">
      ⏳ Loading configuration...
    </div>
  `;

  try {
    // const username = getUsername();
    
    // if (!username) {
    //   throw new Error("Username is required. Please enter your username first.");
    // }
    
    console.log("Requesting config for username:", username);
    
    const res = await fetch(`${API_BASE_URL}/get_config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: username
      })
    });
    
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status}: ${res.statusText} - ${errorText}`);
    }
    
    const response = await res.json();
    console.log("Config data received:", response);
    
    // Handle the response data
    const configData = response.data || response;
    
    renderAllTopicsConfigView(configData);
    
  } catch (err) {
    console.error("View config error:", err);
    configContent.innerHTML = `
      <div class="message error">
        ❌ Failed to load configuration: ${err.message}
      </div>
    `;
  }
}

// Render config view for ALL topics - NEW FUNCTION
function renderAllTopicsConfigView(configData) {
  const configContent = $("configViewContent");
  
  if (!configData || !Array.isArray(configData) || configData.length === 0) {
    configContent.innerHTML = `
      <div class="config-empty">
        📋 No configuration found for this user.
      </div>
    `;
    return;
  }

  let html = `<div class="all-configs-container">`;
  
  // Add summary header
  const totalTopics = configData.length;
  const totalKeywords = configData.reduce((sum, item) => {
    const keywords = item.key_word || item.keywords || [];
    return sum + (Array.isArray(keywords) ? keywords.length : (typeof keywords === 'string' ? keywords.split(',').length : 0));
  }, 0);
  
  html += `
    <div class="config-summary">
      <h3>📊 Configuration Summary</h3>
      <div class="summary-stats">
        <div class="summary-stat">
          <span class="summary-number">${totalTopics}</span>
          <span class="summary-label">Total Topics</span>
        </div>
        <div class="summary-stat">
          <span class="summary-number">${totalKeywords}</span>
          <span class="summary-label">Total Values</span>
        </div>
        <div class="summary-stat">
          <span class="summary-number">${new Date().toLocaleDateString()}</span>
          <span class="summary-label">Last Updated</span>
        </div>
      </div>
    </div>
  `;
  
  // Display each topic configuration
  configData.forEach((config, index) => {
    const topic = config.topic || `Topic ${index + 1}`;
    const id = config.id || index + 1;
    let keywords = config.key_word || config.keywords || [];
    
    // Handle different keyword formats
    if (typeof keywords === 'string') {
      keywords = keywords.split(',').map(k => k.trim()).filter(k => k.length > 0);
    } else if (!Array.isArray(keywords)) {
      keywords = [];
    }
    
    html += `
      <div class="topic-config-card" data-topic="${topic}" data-id="${id}">
        <div class="topic-header">
          <div class="topic-title">
            <span class="topic-icon">📋</span>
            <h4>${topic}</h4>
            <span class="topic-id">ID: ${id}</span>
          </div>
          <div class="topic-keyword-count">
            <span class="keyword-count-badge">${keywords.length} values</span>
          </div>
        </div>
        
        <div class="topic-content">
          <div class="keywords-section">
            <h5>🔑 Value:</h5>
            ${keywords.length > 0 ? `
              <div class="keywords-grid-topic">
                ${keywords.map((keyword, keyIndex) => `
                  <div class="keyword-chip">
                    <span class="keyword-index">${keyIndex + 1}</span>
                    <span class="keyword-value">${keyword}</span>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="no-keywords-topic">
                ❌ No values found for this topic
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  });
  
  html += `</div>`;
  
  // Add usage instructions
  html += `
    <div class="usage-instructions">
      <h4>📖 How to Use This Configuration</h4>
      <div class="instruction-list">
        <div class="instruction-item">
          <span class="instruction-icon">1️⃣</span>
          <span class="instruction-text">Choose a topic from the list above</span>
        </div>
        <div class="instruction-item">
          <span class="instruction-icon">2️⃣</span>
          <span class="instruction-text">Click "Use for Generation" to auto-fill the topic in Mass Generation</span>
        </div>
        <div class="instruction-item">
          <span class="instruction-icon">3️⃣</span>
          <span class="instruction-text">Each value will replace your specified text during mass generation</span>
        </div>
      </div>
    </div>
  `;
  
  configContent.innerHTML = html;
}

// Toggle topic expansion function
window.toggleTopicExpansion = function(topicName) {
  const topicCard = document.querySelector(`[data-topic="${topicName}"]`);
  if (topicCard) {
    topicCard.classList.toggle('expanded');
    const btn = topicCard.querySelector('.expand-topic-btn');
    if (topicCard.classList.contains('expanded')) {
      btn.textContent = '📖 Hide Details';
    } else {
      btn.textContent = '📖 View Details';
    }
  }
};

// Use topic for generation function
window.useTopicForGeneration = function(topicName, keywords) {
  // Close the modal
  document.getElementById('viewConfigModal').style.display = 'none';
  
  // Fill the topic input in the main form
  const topicInput = document.getElementById('topicInput');
  if (topicInput) {
    topicInput.value = topicName;
  }
  
  // Update local config
  currentConfig.topic = topicName;
  currentConfig.keywords = keywords;
  updateConfigStatus();
  
  // Show success message
  showMessage(`✅ Topic "${topicName}" loaded with ${keywords.length} values!`, "success");
  
  // Scroll to mass generation section
  const massGenSection = document.querySelector('#topicInput').closest('.section');
  if (massGenSection) {
    massGenSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Add highlight effect
    massGenSection.style.boxShadow = '0 0 20px rgba(52, 152, 219, 0.5)';
    setTimeout(() => {
      massGenSection.style.boxShadow = '';
    }, 2000);
  }
};

// View config button (unchanged)
$("viewConfigBtn").onclick = async () => {
  $("viewConfigModal").style.display = "block";
  await loadConfigFromAPI();
};

// Close view config modal (unchanged)
$("closeViewConfig").onclick = () => {
  $("viewConfigModal").style.display = "none";
};

// Refresh config (unchanged)
$("refreshConfigBtn").onclick = async () => {
  await loadConfigFromAPI();
};

  // Render config view
  function renderConfigView(configData) {
    const configContent = $("configViewContent");
    
    if (!configData || Object.keys(configData).length === 0) {
      configContent.innerHTML = `
        <div class="config-empty">
          📋 No configuration found for this user.
        </div>
      `;
      return;
    }

    let html = `<div style="margin-bottom: 15px;">`;
    
    // Display each config item with special handling for keywords
    for (const [key, value] of Object.entries(configData)) {
      html += `<div class="config-item">`;
      html += `<h4>${key.charAt(0).toUpperCase() + key.slice(1)}</h4>`;
      
      if (key.toLowerCase() === 'keywords' || key.toLowerCase() === 'keyword') {
        // Handle keywords specially
        if (Array.isArray(value)) {
          html += `<div class="config-keywords">`;
          value.forEach(keyword => {
            html += `<span class="keyword-tag">${keyword}</span>`;
          });
          html += `</div>`;
          html += `<small style="color: #7f8c8d;">Total: ${value.length} keywords</small>`;
        } else if (typeof value === 'string' && value.includes(',')) {
          // If it's a comma-separated string, parse and display as tags
          const keywords = value.split(',').map(k => k.trim()).filter(k => k.length > 0);
          html += `<div class="config-keywords">`;
          keywords.forEach(keyword => {
            html += `<span class="keyword-tag">${keyword}</span>`;
          });
          html += `</div>`;
          html += `<small style="color: #7f8c8d;">Total: ${keywords.length} keywords</small>`;
        } else {
          html += `<p>${value || '<em>Not set</em>'}</p>`;
        }
      } else {
        // Regular display for other fields
        html += `<p>${value || '<em>Not set</em>'}</p>`;
      }
      
      html += `</div>`;
    }
    
    html += `</div>`;
    
    // Add summary
    const itemCount = Object.keys(configData).length;
    html += `
      <div style="text-align: center; color: #7f8c8d; font-size: 14px; margin-top: 15px;">
        📊 Total configuration items: ${itemCount}
      </div>
    `;
    
    configContent.innerHTML = html;
  }

  // Helper function to show messages
  function showMessage(text, type = "success") {
    const container = $("resultContainer");
    const messageDiv = document.createElement("div");
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = text;
    
    // Insert at the top of result container
    if (container.firstChild) {
      container.insertBefore(messageDiv, container.firstChild);
    } else {
      container.appendChild(messageDiv);
    }
    
    // Auto remove after 5 seconds
    setTimeout(() => {
      if (messageDiv.parentNode) {
        messageDiv.parentNode.removeChild(messageDiv);
      }
    }, 5000);
  }

  // Mass Generation functionality - ENHANCED VERSION
  $("massGenBtn").onclick = async () => {
    const prompt = $("promptBox").value.trim();
    const replaceText = $("replaceTextInput").value.trim();
    const imageUrl = $("imageUrl").textContent;
    const topic = $("topicInput").value.trim(); // Get topic from input
    
    if (!prompt) {
      return alert("Vui lòng tạo prompt trước!");
    }
    
    if (!replaceText) {
      return alert("Vui lòng nhập replace text!");
    }

    // Use topic from input if provided, otherwise use config topic
    const finalTopic = topic || currentConfig.topic;
    
    if (!finalTopic && (!currentConfig.keywords || currentConfig.keywords.length === 0)) {
      return alert("Vui lòng nhập topic hoặc cấu hình config trước!");
    }
    
    if (!imageUrl.startsWith("http")) {
      return alert("Vui lòng có URL ảnh hợp lệ!");
    }

    const massGenBtn = $("massGenBtn");
    const originalText = massGenBtn.innerText;
    massGenBtn.innerText = "⏳ Đang xử lý Mass Generation...";
    massGenBtn.disabled = true;

    // CLEAR PREVIOUS RESULTS
    const container = $("resultContainer");
    container.innerHTML = ""; // Clear all previous results

    try {
      // Prepare request body with topic information
      const requestBody = {
        prompt: prompt,
        image_url: imageUrl,
        config: {
          topic: finalTopic, // Include topic in config
          keywords: currentConfig.keywords || []
        },
        replace_text: replaceText,
        username: username,
        token: token,
        topic: finalTopic // Also send topic as separate field for backward compatibility
      };

      console.log("Mass generation request:", requestBody);

      const res = await fetch(`${API_BASE_URL}/gen_mass`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`HTTP ${res.status}: ${res.statusText} - ${errorText}`);
      }

      const data = await res.json();
      console.log("Mass generation result:", data);
      
      if (data.success) {
        renderUrls(container, data.results || [], `Mass Generation Results (Topic: ${finalTopic})`, false); // false = don't clear container
        showMessage(`✅ Mass generation completed successfully! Topic: "${finalTopic}", Generated: ${data.results?.length || 0} images`, "success");
      } else {
        showMessage(`❌ Mass generation failed: ${data.message || "Unknown error"}`, "error");
      }
    } catch (err) {
      console.error("Mass generation error:", err);
      showMessage(`❌ Error during mass generation: ${err.message}`, "error");
    } finally {
      massGenBtn.innerText = originalText;
      massGenBtn.disabled = false;
    }
  };

  // Initialize config status and load config on startup
  updateConfigStatus();
  
  // Auto-load config when page loads if username is available
  setTimeout(async () => {
    if (getUsername()) {
      try {
        await loadConfigFromAPI();
      } catch (err) {
        console.log("Could not auto-load config:", err.message);
      }
    }
  }, 1000);

  // ============================
  // HÀM DÙNG CHUNG - UPDATED TO SUPPORT CLEARING
  // ============================
  function renderUrls(container, urls, label = "Kết quả", clearContainer = true) {
    // Clear container if requested (default behavior for new results)
    if (clearContainer) {
      container.innerHTML = "";
    }
    
    const resultDiv = document.createElement("div");
    resultDiv.innerHTML = `<p><b>${label}:</b></p>`;
    
    if (!urls || urls.length === 0) {
      resultDiv.innerHTML += `<p>❌ Không có ảnh trả về!</p>`;
      container.appendChild(resultDiv);
      return;
    }
    
    urls.forEach(url => {
      const img = document.createElement("img");
      img.src = url;
      img.style.width = "100%";
      img.style.borderRadius = "8px";
      img.style.marginBottom = "10px";
      resultDiv.appendChild(img);

      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.innerText = "🔗 Mở ảnh";
      link.style.display = "block";
      link.style.marginBottom = "20px";
      resultDiv.appendChild(link);
    });
    
    container.appendChild(resultDiv);
  }

  // ============================
  // 3 HÀM RIÊNG CHO 3 MODEL
  // ============================
  async function callOpenAI({ imageUrl, prompt, imageCount, type, ratio, remove_bg }) {
    const apiUrl =
      type === "redesign" ? "/generate_image_from_prompt" : "/generate_image";

    const res = await fetch(`${API_BASE_URL}${apiUrl}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image_url: imageUrl,
        prompt,
        image_count: imageCount,
        ratio,
        remove_bg, 
        username: username,
        token: token
      }),
    });
    const json = await res.json();
    if (!res.ok) throw json;
    return json.urls || [];
  }

  async function callMidjourney({ imageUrl, prompt, processType, ratio, remove_bg}) {
    const apiUrl = "/api/batch-generate-images";
    const body = {
      prompt,
      ratio,
      remove_bg,
      username: username,
      token: token
    };

    // Chỉ gửi image_url nếu processType là "reference" và imageUrl hợp lệ
    if (processType === "reference" && imageUrl && imageUrl.startsWith("http")) {
      body.image_url = imageUrl;
    }

    const res = await fetch(`${API_BASE_URL}${apiUrl}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const json = await res.json();
    if (!res.ok || !json.success) throw json;
    return { grid_url: json.grid_url, message_id: json.message_id, buttons: json.buttons };
  }

  async function callIdeogram({ prompt, imageCount, processType, imageUrl, ratio, remove_bg }) {
    const body = {
      prompt,
      num_images: imageCount,
      ratio, // Thêm ratio
      remove_bg, // Thêm remove_bg
      username: username,
      token: token
    };
    if (processType === "reference" && imageUrl?.startsWith("http")) {
      body.image_references = [imageUrl];
    }
    const res = await fetch(`${API_BASE_URL}/ideogram/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw json;
    return json.images || [];
  }

  async function callGemini({ prompt, imageCount, processType, imageUrl, ratio, remove_bg }) {
    const body = {
      prompt,
      num_images: imageCount,
      ratio, // Thêm ratio
      remove_bg,
      username: username,
      token: token
    };
    if (processType === "reference" && imageUrl?.startsWith("http")) {
      body.image_references = [imageUrl];
    }
    const res = await fetch(`${API_BASE_URL}/gemini/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw json;
    return json.images || [];
  }
  
  // ============================
  // NÚT BẮT ĐẦU - UPDATED TO CLEAR RESULTS
  // ============================
  $("startProcess").addEventListener("click", async () => {
    document.getElementById("mj-upscale-options").style.display = "none";
    const imageUrl = $("imageUrl").textContent;
    const prompt = $("promptBox").value;
    const model = $("modelSelect").value;
    const processType = $("processType").value;
    const imageCount = parseInt($("imageCount").value, 10);
    const ratio = $("ratioSelect").value; // Lấy ratio
    const remove_bg = $("removeBgSelect").value === "False"; // Lấy remove_bg

    if (!imageUrl || !prompt) return alert("Vui lòng crop ảnh và tạo prompt trước");

    const container = $("resultContainer");
    $("startProcess").innerText = "🌀 Đang xử lý...";
    
    // CLEAR PREVIOUS RESULTS at the start
    container.innerHTML = "";

    try {
      let urls = [];

      switch (model) {
        case "openai":
          urls = await callOpenAI({ imageUrl, prompt, imageCount, type: processType, ratio, remove_bg });
          renderUrls(container, urls, "Kết quả (OpenAI)", false); // false = don't clear again
          break;

        case "midjourney":
          const mjResult = await callMidjourney({ imageUrl, prompt, processType, ratio });
          renderUrls(container, [mjResult.grid_url], "Kết quả (Midjourney Grid)", false);
          if (mjResult.grid_url && mjResult.buttons && mjResult.buttons.length) {
            document.getElementById("mj-upscale-options").style.display = "block";
            window._mjMessageId = mjResult.message_id;
            window._mjButtons = mjResult.buttons;
            // Render lại select option theo buttons
            const mjIndexSelect = document.getElementById("mjIndexSelect");
            const removeBg = document.getElementById("removeBg");
            mjIndexSelect.innerHTML = "";
            mjResult.buttons.forEach(btn => {
              const opt = document.createElement("option");
              opt.value = btn.custom_id;
              opt.textContent = btn.label;
              mjIndexSelect.appendChild(opt);
            });
          }
          break;

        case "ideogram":
          urls = await callIdeogram({ prompt, imageCount, processType, imageUrl, ratio, remove_bg });
          renderUrls(container, urls, "Kết quả (Ideogram)", false);
          break;

        case "gemini":
          urls = await callGemini({ prompt, imageCount, processType, imageUrl, ratio, remove_bg });
          renderUrls(container, urls, "Kết quả (Gemini)", false);
          break;
        default:
          container.innerHTML = `<p>❌ Model không hợp lệ!</p>`;
      }
    } catch (err) {
      console.error("Process error:", err);
      container.innerHTML = `<pre style="color:red;">${JSON.stringify(err, null, 2)}</pre>`;
    } finally {
      $("startProcess").innerText = "Bắt đầu";
    }
  });

  $("resetBtn").addEventListener("click", () => {
    $("imagePreview").src = "";
    $("imageUrl").textContent = "";
    $("promptBox").value = "";
    $("modelSelect").value = "openai";
    $("processType").value = "redesign";
    $("resultContainer").innerHTML = "";
    $("replaceTextInput").value = "";
    $("topicInput").value = ""; // Clear topic input
    chrome.storage.local.clear();
  });

  // Helper function to get username
  function getUsername() {
    const el = document.getElementById('username');
    return el ? el.value.trim() : 'default';
  }

  // History functionality
  let allHistory = [];
  let currentPage = 1;
  const pageSize = 10;
  let filteredHistory = [];

  document.getElementById('historyBtn').onclick = async function() {
    try {
      const res = await fetch(`${API_BASE_URL}/get_history?username=${encodeURIComponent(username)}&limit=100`);
      const data = await res.json();
      allHistory = data.history || [];
      currentPage = 1;
      renderHistoryTable();
      document.getElementById('historyModal').style.display = 'block';
    } catch (err) {
      console.error("Error loading history:", err);
      alert("Lỗi khi tải lịch sử!");
    }
  };

  document.getElementById('applyFilter').onclick = function() {
    const username = document.getElementById('filterUsername').value.trim().toLowerCase();
    filteredHistory = allHistory.filter(item => {
      let match = true;
      if (username) {
        match = match && (item.username?.toLowerCase() || "").includes(username);
      }
      return match;
    });
    currentPage = 1;
    renderHistoryTable();
  };
  
  function isFiltering() {
    const username = document.getElementById('filterUsername').value.trim();
    return !!username;
  }

  function renderHistoryTable() {
    const historyList = document.getElementById('historyList');
    const dataToRender = isFiltering() ? filteredHistory : allHistory;
    
    if (!dataToRender.length) {
      historyList.innerHTML = 'Chưa có lịch sử.';
      return;
    }
    
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const pageData = dataToRender.slice(start, end);
    const totalPages = Math.ceil(dataToRender.length / pageSize);

    let html = `
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="border:1px solid #ccc;padding:8px;">#</th>
            <th style="border:1px solid #ccc;padding:8px;">Username</th>
            <th style="border:1px solid #ccc;padding:8px;">Prompt</th>
            <th style="border:1px solid #ccc;padding:8px;">Model</th>
            <th style="border:1px solid #ccc;padding:8px;">Type</th>
            <th style="border:1px solid #ccc;padding:8px;">Images</th>
            <th style="border:1px solid #ccc;padding:8px;">Time</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    pageData.forEach((item, idx) => {
      let images = [];
      if (Array.isArray(item.result)) {
        images = item.result;
      } else if (typeof item.result === "string") {
        try {
          images = JSON.parse(item.result);
          if (typeof images === "string") images = [images];
        } catch (e) {
          if (item.result.startsWith("http")) images = [item.result];
        }
      }
      
      html += `
        <tr>
          <td style="border:1px solid #ccc;padding:8px;">${start + idx + 1}</td>
          <td style="border:1px solid #ccc;padding:8px;">${item.username || ""}</td>
          <td style="border:1px solid #ccc;padding:8px;max-width:300px;word-break:break-word;">${item.prompt || ""}</td>
          <td style="border:1px solid #ccc;padding:8px;">${item.model || ""}</td>
          <td style="border:1px solid #ccc;padding:8px;">${item.type_input || ""}</td>
          <td style="border:1px solid #ccc;padding:8px;">
            ${images.map(url => `<img src="${url}" style="max-width:200px;max-height:200px;width:auto;height:auto;object-fit:contain;border-radius:8px;margin:4px;display:block;" />`).join('')}
          </td>
          <td style="border:1px solid #ccc;padding:8px;">${item.create_time || ""}</td>
        </tr>
      `;
    });
    html += `</tbody></table>`;

    // Phân trang
    html += `
      <div style="margin-top:16px;text-align:center;">
        <button id="prevPage" ${currentPage === 1 ? "disabled" : ""}>Trang trước</button>
        <span style="margin:0 12px;">Trang ${currentPage} / ${totalPages}</span>
        <button id="nextPage" ${currentPage === totalPages ? "disabled" : ""}>Trang sau</button>
      </div>
    `;

    historyList.innerHTML = html;

    // Add event listeners for pagination
    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');
    
    if (prevBtn) {
      prevBtn.onclick = function() {
        if (currentPage > 1) {
          currentPage--;
          renderHistoryTable();
        }
      };
    }
    
    if (nextBtn) {
      nextBtn.onclick = function() {
        if (currentPage < totalPages) {
          currentPage++;
          renderHistoryTable();
        }
      };
    }
  }

  document.getElementById('closeHistory').onclick = function() {
    document.getElementById('historyModal').style.display = 'none';
  };

  document.getElementById('editPromptBtn').onclick = async function() {
    const promptGoc = document.getElementById('promptBox').value.trim();
    const promptYc = document.getElementById('editPromptBox').value.trim();
    if (!promptGoc || !promptYc) {
      alert('Vui lòng nhập cả prompt gốc và yêu cầu chỉnh sửa!');
      return;
    }
    this.innerText = "⏳ Đang chỉnh sửa...";
    try {
      const res = await fetch(`${API_BASE_URL}/edit_prompt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt_goc: promptGoc,
          prompt_yc: promptYc
        })
      });
      const data = await res.json();
      document.getElementById('promptBox').value = data.edited_prompt || "Không chỉnh sửa được prompt.";
    } catch (err) {
      alert("Lỗi khi gọi API chỉnh sửa prompt!");
    } finally {
      this.innerText = "Chỉnh sửa prompt";
    }
  };

  document.getElementById("mjUpscaleBtn").onclick = async function() {
    const custom_id = document.getElementById("mjIndexSelect").value;
    const remove_bg = document.getElementById("removeBg").value === "False"; // Lấy remove_bg
    const message_id = window._mjMessageId;
    const username = window.username || "default";
    const token = window.token || "";

    if (!message_id || !custom_id) {
      alert("Thiếu message_id hoặc custom_id!");
      return;
    }

    this.innerText = "⏳ Đang tách ảnh...";
    this.disabled = true;

    try {
      const res = await fetch(`${API_BASE_URL}/api/mj-upscale-single`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message_id,
          custom_id,
          remove_bg, // Gửi remove_bg
          username,
          token
        })
      });
      const data = await res.json();
      if (data.success && data.image) {
        const container = $("resultContainer");
        // Clear previous results and show only the upscaled image
        renderUrls(container, [data.image], "Ảnh đã tách (Upscale)", true); // true = clear container
      } else {
        alert("Không tách được ảnh!");
      }
    } catch (err) {
      alert("Lỗi khi gọi API tách ảnh!");
    } finally {
      this.innerText = "Tách ảnh";
      this.disabled = false;
    }
  };

  // Close modals when clicking outside
  window.onclick = function(event) {
    const configModal = $("configModal");
    const historyModal = $("historyModal");
    const viewConfigModal = $("viewConfigModal");
    
    if (event.target === configModal) {
      configModal.style.display = "none";
    }
    if (event.target === historyModal) {
      historyModal.style.display = "none";
    }
    if (event.target === viewConfigModal) {
      viewConfigModal.style.display = "none";
    }
  };
});