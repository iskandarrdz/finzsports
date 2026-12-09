<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json");

$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

$data = json_decode(file_get_contents("php://input"));

// Verify required data is sent from React
if(isset($data->userID) && isset($data->facilityID) && isset($data->date) && isset($data->time) && isset($data->duration) && isset($data->total)) {
    
    $userID = (int) $data->userID;
    $facilityID = (int) $data->facilityID;
    $bookingDate = $conn->real_escape_string($data->date);
    $totalAmount = (float) $data->total;
    
    // Convert React's "09:00 PM" into MySQL's "21:00:00" format
    $startTime = date("H:i:s", strtotime($data->time));
    
    // Calculate endTime based on duration (1 or 2 hours)
    $duration = (int) $data->duration;
    $endTime = date("H:i:s", strtotime("+$duration hours", strtotime($startTime)));
    
    // Generate Random Transaction ID
    $transactionID = "TXN-" . rand(1000000, 9999999);
    
    // Insert using your exact column names
    $sql = "INSERT INTO bookings (userID, facilityID, bookingDate, startTime, endTime, totalAmount, transactionID, paymentStatus, bookingStatus) 
            VALUES ($userID, $facilityID, '$bookingDate', '$startTime', '$endTime', $totalAmount, '$transactionID', 'Paid', 'Confirmed')";

    if ($conn->query($sql) === TRUE) {
        $newBookingID = $conn->insert_id; 
        
        // --- NEW CODE: Award Points (RM 1 = 1 Point) ---
        $pointsEarned = floor($totalAmount); 
        $updatePointsSql = "UPDATE users SET rewardPoints = COALESCE(rewardPoints, 0) + $pointsEarned WHERE userID = $userID";
        $conn->query($updatePointsSql);
        // ----------------------------------------------

        echo json_encode([
            "success" => true, 
            "bookingID" => "BKG-" . $newBookingID,
            "txnID" => $transactionID
        ]);
    } else {
        echo json_encode(["success" => false, "message" => "Database error: " . $conn->error]);
    }
} else {
    echo json_encode(["success" => false, "message" => "Missing required booking details (facilityID, duration)."]);
}

$conn->close();
?>