console.log("Start"); // Addded to global executation context

// Once call back function is done, it needs to go back into the call-stack
// Callback is first added to task queue
// Event loop checks if call-stack empty
// If so, callback function is sent to call-stack
// If not, it waits
setTimeout(() => { // Timer web api is registered
    console.log("Callback"); // console api is registered
}, 4000); // callback function is registered, javascript moves to next console.log, it doesn't wait

console.log("End");