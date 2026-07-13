<?php

include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;

	
		
		// get system date
		$tdate = date('Y-m-d');
					
	// get form variables
	$csession = $_POST['session'];
	$typid = $_POST['typid'];
	$buy = $_POST['buy'];
	$fdate = $_POST['fdate'];
	
	
	$constud = count($typid);
	
	$fday = substr($fdate,3,2);
	$fmonth = substr($fdate,0,2);
	$fyear = substr($fdate,6,4);
	$pdate = $fyear.'-'.$fmonth.'-'.$fday;
	
			
		$receiptno = genReceiptNo($fmonth);
		
		function genReceiptNo($mt)
	{
		$mic = microtime(true);
		$unc = substr(str_replace('.', '',$mic), -6);
		
		switch($mt)
		{
			case 1:
				$lt ='RCPT';
				break;
			case 2:
				$lt = 'FGSB';
				break;
			case 3:
				$lt = 'XRDC';
				break;
			case 4:
				$lt = 'KYPD';
				break;
			case 5:
				$lt = 'RYQE';
				break;
			case 6:
				$lt = 'MQGF';
				break;
			case 7:
				$lt = 'TWHG';
				break;
			case 8:
				$lt = 'SOIH';
				break;
			case 9:
				$lt = 'XDJI';
				break;
			case 10:
				$lt = 'NUJ';
				break;
			case 11:
				$lt = 'AVLK';
				break;
			case 12:
				$lt = 'IERL';
				break;
		}
		
		
				$id =  $lt. "-". date("Ymd-His"). "-".$unc;
		
		return $id;	
	}
	
	
	$amt = 0; 
	$smt = 0;
	
	for ($i = 0; $i < $constud; $i++)
	{		
		$amt = $buy[$i];
		
		
		$query_sales = mysql_query("insert into schoolmt.food_sales
									(typid, session,sdate, amt, userid, ssdate, receiptno, ser_date)
									values('$typid[$i]', '$csession', '$pdate', '$amt','$usid', '$tdate','$receiptno', NOW())") or die(mysql_error());
	$smt += $amt; 
		
	}
	 
	
		header("location: food_slaesrecp.php?recp=$receiptno");
?>