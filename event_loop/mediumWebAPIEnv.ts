// Web APIs in action: console and geolocation APIs, they are registered
// getCurrentPosition waits on userAnswer either pos or err
// Let's say we get pos, it's added to task queue
// Then event loop determines if call-stack is empty
// If so, pos is sent to call-stack
navigator.geolocation.getCurrentPosition(
    (position) => console.log(position),
    (error) => console.error(error)
)