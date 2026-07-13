<?php
include_once("../connections/connection.php");	
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$subject = $_POST['code'];
	
	$cosub = count($subject);
	$ctstud = count($studid);
	echo $ctstud; 
		/// get current session
		$qusession = mysql_query("SELECT session from schoolassess.current_session");
		$rwsession = mysql_fetch_assoc($qusession);
		$csession = $rwsession['session'];
		
		
	for($i = 0; $i < $cosub; $i++ )
	{
		$insub = $subject[$i];
		
		//echo $insub ; exit;
	        // insert students into assessment table
		$query_p_duplication = mysql_query("SELECT  code from schoolassess.assessment
											WHERE session = '$csession' and cid = '$class' and code = '$insub'") or die(mysql_error());
		if(mysql_num_rows($query_p_duplication) >=1)
		{
			echo "Subject with code " . $insub . "  has already been added" ."<br/>"; exit;
		}
		else
		{
			
		for($a = 0; $a < $ctstud; $a ++)
		{
			$instud = $studid[$a];
			
	
	$quassessment = mysql_query("insert into schoolassess.assessment
								(studid, session, code,cid)
								values('$instud','$csession','$insub','$class')") or die(mysql_error());
		}
		}
	
	}

	echo "Students subjects added successfully";
	
	function preventDuplication()
	{
		
		
	}

?><?php
	
	mysql_close($schoolcon);
	?>	