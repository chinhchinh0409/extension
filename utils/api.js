const OPENAI_KEY = ""
function blobToBase64(blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result.split(",")[1]);
      reader.readAsDataURL(blob);
    });
  }
  
  async function describeWithGPT(base64Image) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "Bạn là chuyên gia mô tả thiết kế áo thun từ ảnh."
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Hãy mô tả chi tiết thiết kế in trên áo thun trong ảnh sau:" },
              { type: "image_url", image_url: { url: `data:image/png;base64,${base64Image}` } }
            ]
          }
        ],
        max_tokens: 500
      })
    });
  
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || "GPT API Error");
    return json.choices[0].message.content.trim();
  }
  
  async function generateImage(prompt) {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: `create an image of: ${prompt}`,
        model: "dall-e-3",
        n: 1,
        size: "1024x1024",
        response_format: "url"
      })
    });
  
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || "Image API Error");
    return json.data[0].url;
  }