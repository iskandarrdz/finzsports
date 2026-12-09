<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json");

// Connect to database
$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

if(isset($_GET['userID'])) {
    $userID = (int) $conn->real_escape_string($_GET['userID']);
    
    // Join bookings with facilities to get the actual facility name
    $sql = "SELECT b.bookingID, b.transactionID, f.facilityName, b.bookingDate, b.startTime, b.endTime, b.bookingStatus 
            FROM bookings b 
            JOIN facilities f ON b.facilityID = f.facilityID 
            WHERE b.userID = $userID 
            ORDER BY b.bookingDate DESC, b.startTime DESC";
            
    $result = $conn->query($sql);
    $bookings = [];

    if ($result && $result->num_rows > 0) {
        while($row = $result->fetch_assoc()) {
            // Format time to 12-hour AM/PM format
            $startTime = date("h:i A", strtotime($row['startTime']));
            $endTime = date("h:i A", strtotime($row['endTime']));
            
            $bookings[] = [
                "id" => "BKG-" . str_pad($row['bookingID'], 4, "0", STR_PAD_LEFT),
                "facility" => $row['facilityName'],
                "date" => date("M d, Y", strtotime($row['bookingDate'])),
                "time" => $startTime . " - " . $endTime,
                "status" => $row['bookingStatus'],
                "type" => "Normal" // Defaulting to Normal since it's not in the DB schema
            ];
        }
    }
    
    echo json_encode(["success" => true, "bookings" => $bookings]);
} else {
    echo json_encode(["success" => false, "message" => "User ID required."]);
}

$conn->close();
?>