<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json");

$conn = new mysqli("localhost", "root", "", "finzsports_db");

if ($conn->connect_error) {
    die(json_encode(["success" => false, "message" => "Database connection failed"]));
}

// Join matches with users, bookings, and facilities to get all the details
$sql = "SELECT 
            m.matchID, 
            m.skillLevel, 
            m.requiredPlayers, 
            m.currentPlayersCount, 
            m.costPerPlayer, 
            u.userFullName as host_name,
            f.facilityName,
            f.facilityType as sport,
            b.bookingDate,
            b.startTime
        FROM matches m 
        JOIN users u ON m.hostUserID = u.userID 
        JOIN bookings b ON m.bookingID = b.bookingID
        JOIN facilities f ON b.facilityID = f.facilityID
        WHERE m.matchStatus = 'Open' 
        ORDER BY b.bookingDate ASC, b.startTime ASC";

$result = $conn->query($sql);
$matches = [];

if ($result && $result->num_rows > 0) {
    while($row = $result->fetch_assoc()) {
        $slotsLeft = (int)$row['requiredPlayers'] - (int)$row['currentPlayersCount'];
        
        $matches[] = [
            "id" => $row['matchID'],
            "sport" => $row['sport'], // e.g., "Futsal" or "Badminton"
            "facility" => $row['facilityName'], // e.g., "Futsal Court A"
            "host" => $row['host_name'],
            "level" => $row['skillLevel'],
            "slots" => $slotsLeft,
            "total" => (int)$row['requiredPlayers'],
            "date" => date("M d, Y", strtotime($row['bookingDate'])),
            "time" => date("h:i A", strtotime($row['startTime'])),
            "joined" => (int)$row['currentPlayersCount'],
            "cost" => $row['costPerPlayer']
        ];
    }
}

echo json_encode(["success" => true, "matches" => $matches]);
$conn->close();
?>