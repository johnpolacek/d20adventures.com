// Press the poster and the real player takes its place.
for (const video of document.querySelectorAll(".video")) {
  video.addEventListener("click", () => {
    const player = document.createElement("iframe")
    player.src = "https://www.youtube-nocookie.com/embed/QYJKc8mU-Jc?autoplay=1"
    player.title = "The Midnight Summons Gameplay"
    player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"
    video.append(player)
    player.focus()
  }, { once: true })
}
