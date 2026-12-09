<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json");

$conn = new mysqli("localhost", "root", "", "finzsports_db");

if(isset($_GET['userID'])) {
    $userID = (int) $conn->real_escape_string($_GET['userID']);
    
    // 1. Get current reward points
    $userQuery = $conn->query("SELECT rewardPoints FROM users WHERE userID = $userID");
    $userData = $userQuery->fetch_assoc();
    $currentPoints = $userData['rewardPoints'] ? (int)$userData['rewardPoints'] : 0;

    // 2. Get booking history for activity log
    $activityQuery = $conn->query("
        SELECT f.facilityName, b.bookingDate, b.totalAmount 
        FROM bookings b 
        JOIN facilities f ON b.facilityID = f.facilityID 
        WHERE b.userID = $userID 
        ORDER BY b.bookingDate DESC LIMIT 5
    ");

    $activities = [];
    $lifetimePoints = 0;

    // Get lifetime points (sum of all bookings)
    $lifetimeQuery = $conn->query("SELECT SUM(totalAmount) as total FROM bookings WHERE userID = $userID");
    if($lifetimeData = $lifetimeQuery->fetch_assoc()) {
        $lifetimePoints = floor($lifetimeData['total']);
    }

    if ($activityQuery && $activityQuery->num_rows > 0) {
        while($row = $activityQuery->fetch_assoc()) {
            $activities[] = [
                "title" => "Booking " . $row['facilityName'],
                "date" => date("M d, Y", strtotime($row['bookingDate'])),
                "points" => floor($row['totalAmount']),
                "type" => "earned"
            ];
        }
    }
    
    echo json_encode([
        "success" => true, 
        "currentPoints" => $currentPoints,
        "lifetimePoints" => $lifetimePoints,
        "activities" => $activities
    ]);
}
$conn->close();
?>