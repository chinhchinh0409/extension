const imgbbApiKey = "a71830e01050f1e5cee7d5d8557f9f0a";

chrome.runtime.onMessage.addListener((message) => {
  if (message.type !== "LOAD_SCREENSHOT") return;
  if (document.getElementById("cropperOverlay")) return;

  const overlay = document.createElement("div");
  overlay.id = "cropperOverlay";
  Object.assign(overlay.style, {
    position: "fixed",
    top: 0, left: 0,
    width: "100vw", height: "100vh",
    background: "rgba(0,0,0,0.5)",
    zIndex: "999999",
    cursor: "crosshair"
  });
  document.body.appendChild(overlay);

  const img = new Image();
  img.src = message.dataUrl;
  Object.assign(img.style, {
    position: "absolute",
    top: 0, left: 0,
    width: "100%", height: "100%",
    pointerEvents: "none"
  });
  overlay.appendChild(img);

  let startX, startY, box;

  overlay.addEventListener("mousedown", (e) => {
    startX = e.pageX;
    startY = e.pageY;
    box = document.createElement("div");
    Object.assign(box.style, {
      position: "absolute",
      border: "2px dashed yellow",
      background: "rgba(255,255,255,0.2)",
      zIndex: "1000000"
    });
    overlay.appendChild(box);
  });

  overlay.addEventListener("mousemove", (e) => {
    if (!box) return;
    const width = Math.abs(e.pageX - startX);
    const height = Math.abs(e.pageY - startY);
    const left = Math.min(e.pageX, startX);
    const top = Math.min(e.pageY, startY);
    Object.assign(box.style, {
      width: `${width}px`, height: `${height}px`,
      left: `${left}px`, top: `${top}px`
    });
  });

  overlay.addEventListener("mouseup", () => {
    if (!box) return; // ✅ Thêm kiểm tra để tránh lỗi
    
    const rect = box.getBoundingClientRect();
    
    // ✅ Kiểm tra kích thước crop hợp lệ
    if (rect.width < 10 || rect.height < 10) {
      alert("Vui lòng crop một vùng lớn hơn!");
      document.body.removeChild(overlay);
      return;
    }
    
    const canvas = document.createElement("canvas");
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext("2d");

    const tempImg = new Image();
    tempImg.src = message.dataUrl;
    tempImg.onload = () => {
      // ✅ Tính toán tỷ lệ scaling cho đúng
      const scaleX = tempImg.naturalWidth / tempImg.width;
      const scaleY = tempImg.naturalHeight / tempImg.height;
      
      ctx.drawImage(
        tempImg,
        rect.left * scaleX, rect.top * scaleY, 
        rect.width * scaleX, rect.height * scaleY,
        0, 0, rect.width, rect.height
      );

      const base64 = canvas.toDataURL("image/png").split(",")[1];

      // ✅ Hiển thị loading trước khi upload
      const loadingDiv = document.createElement("div");
      Object.assign(loadingDiv.style, {
        position: "fixed",
        top: "50%", left: "50%",
        transform: "translate(-50%, -50%)",
        background: "white",
        padding: "20px",
        borderRadius: "10px",
        zIndex: "1000001",
        fontSize: "16px",
        fontWeight: "bold"
      });
      loadingDiv.textContent = "Đang upload ảnh...";
      overlay.appendChild(loadingDiv);

      fetch(`https://api.imgbb.com/1/upload?key=${imgbbApiKey}`, {
        method: "POST",
        body: new URLSearchParams({ image: base64 })
      })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          const url = data.data.url;
          chrome.storage.local.set({ croppedImageUrl: url });
          
          // ✅ Hiển thị thông báo thành công
          loadingDiv.textContent = "Upload thành công!";
          loadingDiv.style.background = "#4CAF50";
          loadingDiv.style.color = "white";
          
          setTimeout(() => {
            document.body.removeChild(overlay);
          }, 1000);
        } else {
          throw new Error("Upload failed: " + (data.error?.message || "Unknown error"));
        }
      })
      .catch(err => {
        console.error("Lỗi khi upload ảnh:", err);
        
        // ✅ Hiển thị lỗi rõ ràng
        loadingDiv.textContent = "Lỗi upload: " + err.message;
        loadingDiv.style.background = "#f44336";
        loadingDiv.style.color = "white";
        
        setTimeout(() => {
          document.body.removeChild(overlay);
        }, 2000);
      });
    };
  });

  // ✅ Thêm phím ESC để đóng overlay
  const handleEscape = (e) => {
    if (e.key === "Escape") {
      document.body.removeChild(overlay);
      document.removeEventListener("keydown", handleEscape);
    }
  };
  document.addEventListener("keydown", handleEscape);
});