const button = document.getElementById("removeBgButton");

button.addEventListener("click", async () => {

    const fileInput = document.getElementById("imageInput");

    if (!fileInput.files.length) {
        alert("Select an image first");
        return;
    }

    const formData = new FormData();
    formData.append("image", fileInput.files[0]);

    const response = await fetch("/remove-bg", {
        method: "POST",
        body: formData
    });

    const blob = await response.blob();

    const img = document.createElement("img");
    img.src = URL.createObjectURL(blob);

    const container = document.getElementById("resultContainer");
    container.innerHTML = "";
    container.appendChild(img);

    const downloadButton = document.getElementById("downloadButton");
    downloadButton.style.display = "block";
    downloadButton.addEventListener("click", () => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "output.png";
        link.click();
    });
});