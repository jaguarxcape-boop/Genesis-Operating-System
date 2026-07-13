<?php
	include_once("../connections/connection.php");	
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
	if(isset($_POST['send']))
	{
		
	// get form variables
	$payee = $_POST['payee'];
	$pvno = $_POST['pvno'];
	$cheque = $_POST['cheque'];
	$ppdate = $_POST['pdate'];
	
	$pdate = getDate1($ppdate);
	
	
		Preventempty($payee);
		
	
	$result = "insert into schoolacc.payee
			(payee, pvno, chequeno, pdate)
			values('$payee','$pvno','$cheque', '$pdate')" ;
	$query= mysql_query($result) or die("No base connected");
	
		$pqu = mysql_query("SELECT	max(pid) as id from schoolacc.payee")or die("Database not connected");
		$pft = mysql_fetch_array($pqu);
		$pid = $pft['id'];
	}
	
	function Preventempty($rgno)
	{
		if ( $rgno =='')
		{
			header("Location: expenses1.php");exit;
		}
		
	}
	
	function getDate1($date1)
			{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;
			
			}
		
	mysql_close($schoolcon);
	
	header("Location: expenses.php?pid=$pid&pdate=$pdate");
?>

