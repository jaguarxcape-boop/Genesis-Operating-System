<?php
session_start();
include_once("../connections/connection.php");
$usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
	
	//get report sheet variables
	$query_repo = mysql_query("SELECT squant, t2.material, t3.class, t4.dept_name  from schoolmt.stock_gage as t1
								left join schoolmt.materials as t2 on t2.mid = t1.mid
								left JOIN schoolinfo.class as t3 on t3.cid = t1.cid
								left join schoolinfo.department as t4 on t4.deptid = t1.deptid
								order by t2.type, t3.class");

	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - School Materials</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
    
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                              <form name="frm" action= "" method="post">      
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">SCHOOL MATERIALS INSTOCK </td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="2" style="color:#09C; font-weight:bold;">
                                                          
     
     
                                                        
                                                        </td>
                                                        <td width="33%" style="color:#09C; font-weight:bold;"></td>
                                                </tr>
      
                                                            
        
         <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td width="13%">S/N</td>
        <td width="54%"> SCHOOL MATERIAL </td>
        <td>Quantity  Available</td>
        </tr>
    <?php
		$num = 1;
		
	
		while($row_assess = mysql_fetch_array($query_repo))
		{
			if($num%2 ==1)
			{  
				
	?>
    <tr style="background-color:#DDD; font-weight:bold; "> 
    	<td> <?php  echo $num; ?>
        
        </td>
        <td align="left"><?php  echo $row_assess['class'] . " ". $row_assess['material']; ?> </td>
        <td align="center"><?php  echo $row_assess['squant']; ?></td>
        </tr>
    <?php
			}
			if($num%2 ==0)
			{
				
	?>
    <tr style="background-color:#BBB; font-weight:bold; "> 
    	<td> <?php  echo $num; ?></td>
        <td align="left"><?php  echo $row_assess['class'] . " ". $row_assess['material']; ?> </td>
        <td align="center"><?php  echo $row_assess['squant']; ?></td>
        </tr>
    <?php
			}
			$num++;
			
		}
	?>
         <tr>
           <td colspan="3">
             <br /> 
             <hr  style=" color:#03F"/></td></tr>
         
   
                                   <tr id='bgg'>
                                                              <td></td> <td>&nbsp;</td> 
                                                        <td> 
                                                        </td>
                                   </tr>
          </form>   
          <tr>
          <td colspan="3">
    
     </td>
     
     	</tr>
                                              </table>
             
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                          </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>

<!--  
1 get the class list
2. get the pupils in the class
3. use a link to selesct the dedials of each pupils and  update the promotion details of that pupils
4 update the conduct, interst, and attitude of each pupils in the class


->