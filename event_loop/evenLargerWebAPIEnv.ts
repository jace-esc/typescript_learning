console.log("Start");


// Timer is registered, Call-back timer waits
// Goes into task queue, picked by event loop, then sent to call-stack
// If other long-running processes are running, it will wait
// In this example, it will be the last process to run
setTimeout(() => {
    console.log("Inside setTimeout");
}, 4000);

// Fetch is registered, Call-back promise waits
// For priority tasks, CBP is sent to Microtask queue, picked by the event loop, and sent to the call-stack
fetch("https://www.abc.com/data")
.then(() => {
    console.log("Data received");
});

// Last console is registered, sent to task queue, and put onto the call-stack before the other APIs are finished
console.log("End");